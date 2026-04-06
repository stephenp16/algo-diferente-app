<template>
  <ion-page>
    <ion-header :translucent="true">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-menu-button color="primary"></ion-menu-button>
        </ion-buttons>
        <ion-title>Nuevo miembro del PED</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content :fullscreen="true">
      <div id="container" class="mx-5">
        <div class="form-group">
          <div :style="`height: 230px;
                      background-image: url(${logo});
                      background-size: contain;
                      background-repeat: no-repeat;
                      background-position: center;`">
          </div>
          <p class="fw-bolder mb-5" style="color: #008f4b;margin-top: -15px;">Partido Esperanza Democrática</p>
          <p class="fw-bolder mb-4">Inscripción de Miembro</p>
        </div>
        <div class="form-group mb-3">
          <label for="dni" class="form-label">Número de cédula</label>
          <div class="input-group">
            <input type="number" ref="dni" name="dni" id="dni" maxlength="11" class="form-control" autocomplete="off" @keyup="getCitizenByDni" />
            <button v-if="isSupported" class="btn btn-sm btn-warning" @click.prevent="scan()">
              <ion-icon style="margin-top: 5px;" name="barcode-outline" size="large" :ios="barcodeOutline" :md="barcodeOutline"></ion-icon>
            </button>
          </div>
          <div class="invalid-feedback" data-field="dni" style="display: block;" v-if="dniNotFound">El número de cédula no existe</div>
        </div>
        <!--
        <div class="form-group">
          <button class="btn btn-warning w-100 fw-bolder text-white">Escanear documento</button>
        </div>-->
        <div class="form-group position-absolute w-100" style="top: 130%">
          <p>Algo Diferente</p>
          <p><a href="https://alterbpo.com/apps/algodiferente/privacypolicy.html" @click.prevent="showPrivacyPolicePage()">Política de privacidad</a></p>
        </div>
      </div>

    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import {IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonPage, IonTitle, IonToolbar} from '@ionic/vue';
import {barcodeOutline} from "ionicons/icons";
import {onBeforeMount, ref} from "vue";
import {getCitizenByDni as apiGetCitizenByDni} from "@/services/api";
import {toast} from "@/services/toast";
import router from "@/router";
import {Barcode, BarcodeFormat, BarcodeScanner} from "@capacitor-mlkit/barcode-scanning";
import logo from "../../public/logo.png";

const isSupported = ref(false);

onBeforeMount(() => {
  BarcodeScanner.isSupported().then((result) => {
    isSupported.value = result.supported;
  });
});

async function scan(): Promise<void> {
  alert('Enfoca con la cámara la parte de atrás de tu cédula. Procura que el código de barras quede en el centro del cuadro.');

  const granted = await requestPermissions();
  if (!granted) {
    isSupported.value = false;
    return;
  }
  const { barcodes } = await BarcodeScanner.scan({
    formats: [BarcodeFormat.Codabar]
  });

  barcodes.map((barcode: Barcode) => {
    if (barcode.rawValue.length == 13) {
      dni.value.value = barcode.rawValue.substring(1, 12);
      getCitizenByDni();

      return false;
    }
  });
}

async function requestPermissions(): Promise<boolean> {
  const { camera } = await BarcodeScanner.requestPermissions();
  return camera === 'granted' || camera === 'limited';
}

const dni = ref();
const dniNotFound = ref(false);

const getCitizenByDni = async () => {
  const dniNumber = dni.value.value;

  dni.value.classList.remove('is-invalid');
  dniNotFound.value = false;

  if (dniNumber.length === 11) {
    try {
      const citizen = await apiGetCitizenByDni(dniNumber);
      dni.value.value = '';
      toast.success(`Hola ${citizen.first_name} ${citizen.last_name}, juntos podemos hacer algo diferente!`);

      await router.push({
        name: 'register',
        params: {
          dni: citizen.dni,
        },
        query: {
          citizen: JSON.stringify(citizen),
        }
      });
    } catch (err) {
      dni.value.classList.add('is-invalid');
      dniNotFound.value = true;
    }
  } else if (dniNumber.length > 11) {
    dni.value.value = dniNumber.slice(0, 11);
  }
}

const showPrivacyPolicePage = () => {
  router.push({name: 'privacy-police'});
}
</script>

<style scoped>
#container {
  text-align: center;
  position: absolute;
  left: 0;
  right: 0;
  top: 40%;
  transform: translateY(-50%);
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
