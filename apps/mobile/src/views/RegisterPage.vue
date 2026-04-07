<template>
  <ion-page>
    <ion-header :translucent="true">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-menu-button color="primary"></ion-menu-button>
        </ion-buttons>
        <ion-title>Registro ciudadano</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content :fullscreen="true">
      <div id="container" class="mx-3 my-3">
        <form @submit.prevent="submitRegisterMemberForm" novalidate>
          <div class="form-group mb-3">
            <label class="form-label" for="dni">Cédula</label>
            <input type="number" class="form-control" placeholder="" :value="citizen.dni" disabled />
            <input type="hidden" name="dni" id="dni" :value="citizen.dni" />
          </div>
          <div class="form-group mb-3">
            <label class="form-label" for="first_name">Nombres</label>
            <input type="text" autocomplete="off" name="first_name" id="first_name" class="form-control" :value="citizen.first_name" disabled />
          </div>
          <div class="form-group mb-3">
            <label class="form-label" for="last_name">Apellidos</label>
            <input type="text" autocomplete="off" name="last_name" id="last_name" class="form-control" :value="citizen.last_name" disabled />
          </div>
          <div class="form-group mb-3">
            <label class="form-label" for="birth_date">Fecha de nacimiento</label>
            <input type="date" name="birth_date" id="birth_date" class="form-control" :value="citizen.birth_date ? String(citizen.birth_date).substring(0, 10) : ''" disabled />
            <div class="invalid-feedback" data-field="birth_date"></div>
          </div>
          <div class="form-group mb-3">
            <label class="form-label" for="phone">Teléfono</label>
            <input type="tel" autocomplete="off" name="phone" id="phone" class="form-control" required />
            <div class="invalid-feedback" data-field="phone"></div>
          </div>
          <div class="form-group mb-3">
            <label class="form-label" for="email">Correo electrónico</label>
            <input type="email" autocomplete="off" name="email" id="email" class="form-control" />
            <div class="invalid-feedback" data-field="email"></div>
          </div>
          <input type="hidden" name="platform" value="mobile_app" />
          <input type="hidden" name="country" :value="MomentHelpers.getCountryByTimeZone()" />
          <div class="form-group mb-3">
            <label class="form-label" for="residence_country">País de residencia</label>
            <select type="text" name="residence_country" id="residence_country" class="form-select">
              <option value="">Seleccione país</option>
              <option :key="countryName" v-for="countryName in countryNames" :value="countryName">{{ countryName }}</option>
            </select>
            <div class="invalid-feedback" data-field="country"></div>
          </div>
          <div class="address-block">
            <div class="form-group mb-3">
              <label class="form-label" for="residence_province">Provincia</label>
              <input type="text" name="residence_province" id="residence_province" class="form-control">
              <div class="invalid-feedback" data-field="residence_province"></div>
            </div>
            <div class="form-group mb-3">
              <label class="form-label" for="residence_municipality">Municipio</label>
              <input type="text" name="residence_municipality" id="residence_municipality" class="form-control">
              <div class="invalid-feedback" data-field="residence_municipality"></div>
            </div>
            <div class="form-group mb-3">
              <label class="form-label" for="residence_sector">Sector</label>
              <input type="text" autocomplete="off" name="residence_sector" id="residence_sector" class="form-control">
              <div class="invalid-feedback" data-field="residence_sector"></div>
            </div>
            <div class="form-group mb-3">
              <label class="form-label" for="residence_postal_code">Código postal</label>
              <input type="number" name="residence_postal_code" id="residence_postal_code" class="form-control">
              <div class="invalid-feedback" data-field="residence_postal_code"></div>
            </div>
            <div class="form-group mb-3">
              <label class="form-label" for="residence_address">Dirección actual</label>
              <input type="text" autocomplete="off" name="residence_address" id="residence_sector" class="form-control">
              <div class="invalid-feedback" data-field="residence_address"></div>
            </div>
          </div>

          <!-- Phase 7: redes sociales (todas opcionales) -->
          <div class="social-block">
            <h6 class="mt-3 mb-2 fw-bold">Redes sociales <small class="text-muted">(opcional)</small></h6>
            <div class="form-group mb-2">
              <label class="form-label" for="sm_facebook">Facebook</label>
              <input type="text" name="sm_facebook" id="sm_facebook" class="form-control" placeholder="facebook.com/usuario">
            </div>
            <div class="form-group mb-2">
              <label class="form-label" for="sm_instagram">Instagram</label>
              <input type="text" name="sm_instagram" id="sm_instagram" class="form-control" placeholder="@usuario">
            </div>
            <div class="form-group mb-2">
              <label class="form-label" for="sm_tiktok">TikTok</label>
              <input type="text" name="sm_tiktok" id="sm_tiktok" class="form-control" placeholder="@usuario">
            </div>
            <div class="form-group mb-2">
              <label class="form-label" for="sm_x">X (Twitter)</label>
              <input type="text" name="sm_x" id="sm_x" class="form-control" placeholder="@usuario">
            </div>
            <div class="form-group mb-2">
              <label class="form-label" for="sm_whatsapp">WhatsApp</label>
              <input type="tel" name="sm_whatsapp" id="sm_whatsapp" class="form-control" placeholder="809-000-0000">
            </div>
            <div class="form-group mb-2">
              <label class="form-label" for="sm_linkedin">LinkedIn</label>
              <input type="text" name="sm_linkedin" id="sm_linkedin" class="form-control" placeholder="linkedin.com/in/usuario">
            </div>
            <div class="form-group mb-3">
              <label class="form-label" for="sm_youtube">YouTube</label>
              <input type="text" name="sm_youtube" id="sm_youtube" class="form-control" placeholder="youtube.com/@canal">
            </div>
          </div>

          <div class="form-group mb-3">
            <div class="form-check">
              <label class="form-check-label" for="terms_ok">Acepto los <a href="#" @click.prevent="showTermsAndConditions">Términos y condiciones</a></label>
              <input type="checkbox" name="terms_ok" id="terms_ok" class="form-check-input" required>
              <div class="invalid-feedback" data-field="terms_ok">Debe aceptar los términos y condiciones</div>
            </div>
          </div>

          <div class="form-group mb-3">
            <div class="form-check">
              <label class="form-check-label" for="privacy_ok">Acepto la <a href="#" @click.prevent="showPrivacyPolice">Política de privacidad</a></label>
              <input type="checkbox" name="privacy_ok" id="privacy_ok" class="form-check-input" required>
              <div class="invalid-feedback" data-field="privacy_ok">Debe aceptar la política de privacidad</div>
            </div>
          </div>

          <div class="form-group mb-3">
            <div class="form-check">
              <label class="form-check-label" for="wants_to_be_delegate">Quiero ser delegado de mesa</label>
              <input type="checkbox" name="wants_to_be_delegate" id="wants_to_be_delegate" class="form-check-input">
            </div>
          </div>

          <div class="form-group mb-3">
            <button type="submit" class="btn btn-warning w-100 fw-bolder text-white">Registrarse</button>
          </div>
        </form>
      </div>
    </ion-content>
  </ion-page>

</template>

<script setup lang="ts">
import {IonButtons, IonContent, IonHeader, IonMenuButton, IonPage, IonTitle, IonToolbar} from '@ionic/vue';
import {AxiosError} from "axios";
import router from "@/router";
import {useRoute} from "vue-router";
import {Citizen, MemberRegisterPayload} from "@/services/types";
import FormHelpers from "@/helpers/FormHelpers";
import {MomentHelpers} from "@/helpers/MomentHelpers";
import {registerMember} from "@/services/api";
import {toast} from "@/services/toast";

const route = useRoute();
const citizen = {} as Citizen;

if (route.query.citizen && typeof route.query.citizen === 'string') {
  Object.assign(citizen, JSON.parse(route.query.citizen));
}

const showTermsAndConditions = () => {
  router.push({name: 'terms'});
};

const showPrivacyPolice = () => {
  router.push({name: 'privacy-police'});
};

const submitRegisterMemberForm = async () => {
  const form = document.querySelector('form') as HTMLFormElement;
  FormHelpers.clearErrors(form);
  form.classList.add('loading');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fd = new FormData(form);

  // Phase 7: construir social_media solo con campos no vacios
  const socialMedia: Record<string, string> = {};
  const smKeys = ['facebook', 'instagram', 'tiktok', 'x', 'whatsapp', 'linkedin', 'youtube'];
  for (const k of smKeys) {
    const v = String(fd.get('sm_' + k) || '').trim();
    if (v) socialMedia[k] = v;
  }

  const payload: MemberRegisterPayload = {
    dni: citizen.dni,
    phone_number: String(fd.get('phone') || ''),
    email: (fd.get('email') as string) || null,
    residence_country: (fd.get('residence_country') as string) || MomentHelpers.getCountryByTimeZone(),
    residence_province: (fd.get('residence_province') as string) || null,
    residence_municipality: (fd.get('residence_municipality') as string) || null,
    residence_sector: (fd.get('residence_sector') as string) || null,
    residence_address: (fd.get('residence_address') as string) || null,
    residence_postal_code: (fd.get('residence_postal_code') as string) || null,
    wants_to_be_delegate: fd.get('wants_to_be_delegate') === 'on',
    registered_from_country: MomentHelpers.getCountryByTimeZone(),
    registered_from_platform: 'mobile_app',
    terms_ok: fd.get('terms_ok') === 'on',
    privacy_ok: fd.get('privacy_ok') === 'on',
    terms_version: '2025-01-25',
    privacy_version: '2025-01-25',
    ...(Object.keys(socialMedia).length ? { social_media: socialMedia } : {}),
  };

  try {
    await registerMember(payload);
    form.classList.remove('loading');
    form.reset();
    toast.success('Gracias por registrarte! Puedes usar esta app para registrar a mas ciudadanos.');
    router.push({name: 'get-dni'});
  } catch (err) {
    form.classList.remove('loading');
    FormHelpers.handleAxiosError(form, err as AxiosError);
  }
}

const countryNames = [
  'ESTADOS UNIDOS',
  'VENEZUELA',
  'CANADA',
  'PANAMA',
  'SUIZA',
  'ITALIA',
  'HOLANDA',
  'ANTILLAS MENORES',
  'FRANCIA',
  'ALEMANIA',
  'GUATEMALA',
  'COSTA RICA',
  'URUGUAY',
  'NICARAGUA',
  'LUXEMBURGO',
  'COLOMBIA',
  'ISLAS TURCAS Y CAICAS',
  'AUSTRIA',
  'MARTINICA',
  'SANTIAGO DE CHILE',
].sort();

countryNames.unshift('REPÚBLICA DOMINICANA');


</script>

<style scoped>
#container {
  position: absolute;
  left: 0;
  right: 0;
}

#container strong {
  font-size: 20px;
  line-height: 26px;
}

#container p {
  font-size: 16px;
  line-height: 22px;
  color: #8c8c8c;
  margin: 0;
}

#container a {
  text-decoration: none;
}
</style>
