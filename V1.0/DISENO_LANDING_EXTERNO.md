# Diseño: Landing externo con mapeo de campos + captura por imagen

> Estado: **CÓDIGO IMPLEMENTADO y verificado en sintaxis — pendiente de DESPLIEGUE a Elastic Beanstalk.**
> Fecha: 2026-06-05. App: Algo Diferente (V1.0) sobre AWS Elastic Beanstalk.
> Ver "12. Estado de implementación" al final.

## 1. Objetivo
Convertir el modo `external_url` de las landing pages (hoy solo un redirect 302) en una
**integración real** con un landing alojado afuera (Webflow/WordPress, etc.):

- Se conecta con un **`<script>` (snippet)** que se pega en el landing externo.
- Un **mapeo campo-por-campo** (configurado en el admin) define, para cada campo, su rol:
  - **ESCRIBE** al sistema (input del form externo → crea/actualiza el ciudadano), o
  - **PRESENTA** datos de consulta en el landing (padrón/estado → se muestra en el landing).
- Si la cédula **no está en el padrón**, se captura por **foto de cédula (frontal + trasera)**,
  se transcriben los datos por **OCR**, y el registro queda **PENDIENTE** de validación por un admin.

## 2. Decisiones cerradas
| Tema | Decisión |
|---|---|
| Mecanismo de conexión | **API + snippet JS** servido por nosotros |
| Cédula < 11 dígitos | Mensaje exacto: **"Error. Cantidad de numeros incompletos."** |
| Cédula no aparece en padrón (cualquier otro caso) | Pedir **foto frontal + trasera** → guardar imagen → **OCR** → estado **PENDIENTE** |
| Transcripción de datos | **OCR automático** (AWS Textract) + confirmación del admin |
| Alcance del flujo no-padrón | **Landing externo + registro interno** (toda la app) |
| Campos obligatorios | **NÚMERO DE CÉDULA, TELÉFONO, CORREO ELECTRÓNICO** |
| Presentar datos del padrón en público | Mínimo (confirmar nombre); colegio/dirección NO por defecto (privacidad) |

## 3. Flujo de validación de cédula
```
Cédula → ¿tiene 11 dígitos?
  NO  → "Error. Cantidad de numeros incompletos."   (no avanza)
  SÍ  → GET /:slug/lookup?cedula=  (consulta padrón)
         ├─ ENCONTRADA      → auto-rellena nombre/provincia → registra (verificado_padron)
         └─ NO ENCONTRADA   → flujo de captura por imagen (modal del snippet):
                               1. pide foto FRONTAL + TRASERA
                               2. sube a S3 privado
                               3. OCR (Textract) → pre-llena datos
                               4. crea registro estado = pendiente_revision
         └─ YA REGISTRADA   → aviso "ya registrada" (no duplica)
```
Obligatorios siempre: **cédula, teléfono, correo**.

## 4. Cambios de modelo de datos

### LandingPage (+2 columnas)
- `field_mapping` JSON — el mapeo (ver formato abajo).
- `allowed_origins` JSON — dominios externos permitidos para CORS (por-landing, nunca `*`).

```json
{
  "write": [
    {"system_field":"cedula","external_name":"cedula","required":true},
    {"system_field":"phone","external_name":"telefono","required":true},
    {"system_field":"email","external_name":"correo","required":true},
    {"system_field":"additional:voto_2024","external_name":"voto","required":false}
  ],
  "present": [
    {"source":"padron.full_name","target":"#nombre-out"},
    {"source":"registration.status","target":"#estado-out"}
  ]
}
```

### Citizen (+ campos)
- `verification_status` ENUM(`verificado_padron`,`pendiente_revision`,`aprobado`,`rechazado`)
- `cedula_front_url` STRING(500) — S3 privado
- `cedula_back_url`  STRING(500) — S3 privado
- `ocr_data` JSON — extracción cruda del OCR (para auditoría/corrección)
- `reviewed_by` CHAR(36) NULL, `reviewed_at` DATETIME NULL

## 5. Backend — endpoints (V1.0)
Todos los públicos validan **Origin contra `allowed_origins` de ESA landing** y están **rate-limited**.

| Método | Ruta | Rol |
|---|---|---|
| GET  | `/api/landing-pages/:slug/config` | El snippet se auto-configura (mapeo público + branding; sin secretos) |
| GET  | `/api/landing-pages/:slug/lookup?cedula=` | **PRESENTA** — padrón (mínimo) + estado de registro |
| POST | `/api/landing-pages/:slug/register` | **ESCRIBE** — caso padrón (JSON) o caso imagen (multipart: front+back) |
| GET  | `/landing-connect.js` | El snippet JS servido por nosotros |
| GET  | `/api/citizens/pending` | (admin) cola de pendientes |
| POST | `/api/citizens/:id/approve` · `/reject` | (admin) validar/rechazar |
| PUT  | `/api/citizens/:id` | (admin) corregir datos transcritos |

**Caso imagen en `/register`:** recibe `multipart/form-data` con `cedula_front`, `cedula_back` +
campos obligatorios → sube imágenes a S3 (`algodiferente-uploads-prod`, privado) →
llama **Textract** → guarda `ocr_data` + pre-llena → crea Citizen `pendiente_revision`.

## 6. OCR (AWS Textract)
- Usa el **IAM role** del entorno EB (sin credenciales extra).
- `DetectDocumentText` / `AnalyzeID` sobre la imagen frontal → parsea cédula, nombres,
  fecha de nacimiento (heurística para el layout de la cédula dominicana).
- **Best-effort:** el registro queda PENDIENTE igual; el admin confirma/corrige. La precisión
  del OCR no es crítica porque siempre hay validación humana.

## 7. El snippet (lo que pega el cliente)
```html
<script src="https://algodiferente.do/landing-connect.js" data-landing="mi-slug"></script>
```
1. Baja `/config`. 2. Al `blur` de la cédula → `/lookup` → inyecta en los `target` (PRESENTA).
3. Valida 11 dígitos ("Error. Cantidad de numeros incompletos."). 4. Si el padrón no la
encuentra → **abre un modal propio** pidiendo foto frontal+trasera (así el sitio externo no
tiene que construir esa UI). 5. Al enviar → `POST /register` (JSON o multipart) → muestra
confirmación ("registro recibido, pendiente de validación").

## 8. UI de admin
- **Constructor de mapeo** dentro de "Conectar URL externa": tabla de ESCRIBE
  (`campo del sistema ▼ ↔ nombre externo ☐ requerido`), tabla de PRESENTA
  (`fuente ▼ → selector`), campo `allowed_origins`, y el snippet generado para copiar.
- **Cola de pendientes** (nueva pantalla): lista de registros `pendiente_revision` con las
  imágenes (frontal/trasera), datos del OCR editables, y botones Aprobar / Rechazar.

## 9. Seguridad y privacidad (Ley 172-13)
- **CORS por-landing** (solo `allowed_origins`) — barrera principal contra abuso del API público.
- **Rate-limit** por IP en `/lookup` y `/register` + honeypot/captcha en el form (evita
  enumeración del padrón y registros falsos masivos).
- `/lookup` devuelve **lo mínimo** (confirmar nombre); colegio/dirección NO por defecto.
- **Imágenes de cédula = PII sensible:** bucket S3 **privado**, acceso solo a admins
  autenticados (URLs prefirmadas de corta duración), nunca público.
- El padron-api ya **audita** cada consulta (cédula hasheada).

## 10. Plan de implementación (fases)
1. **Migración + modelos:** `field_mapping`, `allowed_origins` (LandingPage); `verification_status`,
   `cedula_front_url`, `cedula_back_url`, `ocr_data`, `reviewed_*` (Citizen).
2. **Backend:** CORS por-landing, `/config`, `/lookup`, `/register` (JSON + multipart), Textract,
   endpoints de admin (pending/approve/reject).
3. **Snippet** `landing-connect.js` (incl. modal de captura de imágenes).
4. **UI admin:** constructor de mapeo + cola de pendientes.
5. **Seguridad:** rate-limit, captcha/honeypot, prefirmas S3.
6. **Pruebas** en entorno/preview → **deploy a Elastic Beanstalk** (no directo a prod).

## 11. Notas de despliegue
- Requiere **deploy de código a EB** (más que los cambios de env vars de esta sesión).
- La migración agrega columnas (idempotente vía sync/migración).
- Permisos IAM del rol de EB: agregar `textract:*` (mínimo necesario) y acceso de escritura
  al bucket de uploads.

## 12. Estado de implementación (2026-06-05)
**CÓDIGO COMPLETO y verificado en sintaxis. NO desplegado, NO probado en runtime.**

Archivos:
- `models/LandingPage.js` (+`field_mapping`, `allowed_origins`), `models/Citizen.js`
  (+`verification_status`, `cedula_front_url`, `cedula_back_url`, `ocr_data`, `reviewed_by/at`).
- `server.js`: `safeAlter` de las columnas nuevas + montaje `/api/registrations`.
- `routes/landingPages.js`: `GET /:slug/config`, `GET /:slug/lookup`, `POST /:slug/register`
  (padrón / imagen+OCR+pendiente), + persistencia de `field_mapping`/`allowed_origins` en POST/PUT.
- NUEVO `routes/registrationReview.js` (cola admin: list/approve/reject + imágenes prefirmadas).
- NUEVO `services/imageStorage.js` (S3 privado), `middleware/landingCors.js` (CORS por-landing).
- NUEVO `public/landing-connect.js` (snippet con modal de imágenes).
- `public/index.html`: constructor de mapeo en el editor de landing + nav/sección "Validación pendiente".
- `package.json`: + `@aws-sdk/client-{s3,textract,rekognition}` + `@aws-sdk/s3-request-presigner`.
- OCR reutiliza `services/kyc.js` → `kyc-aws.js ocrCedula` (Textract `AnalyzeID`), ya existente.

### Runbook de despliegue (pendiente)
1. **IAM** — al role de instancia del entorno EB `algodiferente-prod`, agregar permisos:
   `textract:AnalyzeID`, y `s3:PutObject` + `s3:GetObject` sobre `arn:aws:s3:::algodiferente-uploads-prod/*`.
2. **Env vars** en `algodiferente-prod`: `KYC_PROVIDER=aws`, `S3_UPLOADS_BUCKET=algodiferente-uploads-prod`,
   `AWS_REGION=us-east-1` (y opcional `LANDING_PUBLIC_RATE=20`).
3. **Deploy del código** a EB (el `npm install` baja las nuevas deps; la migración `safeAlter`
   corre sola al arrancar y es idempotente).
4. **Probar** antes de exponer: crear una landing `external_url` con su mapeo + dominio CORS,
   pegar el snippet en una página de prueba, registrar una cédula EN padrón (verificado) y otra
   NO en padrón (sube imágenes → OCR → aparece en "Validación pendiente" → aprobar).
