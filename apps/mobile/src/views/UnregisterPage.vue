<template>
  <ion-page>
    <ion-header :translucent="true">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-menu-button color="primary"></ion-menu-button>
        </ion-buttons>
        <ion-title>Borrar mis datos</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content :fullscreen="true">
      <div id="container" class="ion-padding">
        <form @submit.prevent="unregisterMember" ref="unregisterMemberForm" novalidate>
          <div class="form-group mb-3">
            <label for="dni">Cédula</label>
            <input type="text" class="form-control" name="dni" id="dni" v-model="dni" required>
            <div class="invalid-feedback" data-field="dni"></div>
          </div>
          <div class="form-group mb-3">
            <label for="phone_number">Número de teléfono</label>
            <input type="text" class="form-control" name="phone_number" id="phone_number" v-model="phoneNumber" required>
            <div class="invalid-feedback" data-field="phone_number"></div>
          </div>
          <div class="form-group mb-3">
            <button class="btn btn-danger w-100" type="submit" :disabled="!dni || !phoneNumber">Borrar mis datos</button>
          </div>
        </form>
      </div>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { IonButtons, IonContent, IonHeader, IonMenuButton, IonPage, IonTitle, IonToolbar } from '@ionic/vue';
import {ref} from "vue";
import FormHelpers from "@/helpers/FormHelpers";
import {AxiosError} from "axios";
import {unregisterMember as apiUnregisterMember} from "@/services/api";
import {toast} from "@/services/toast";

const dni = ref('');
const phoneNumber = ref('');
const unregisterMemberForm = ref();

const resetForm = () => {
  if (!unregisterMemberForm.value) return;
  unregisterMemberForm.value.reset();
  unregisterMemberForm.value.classList.remove('was-validated');
  dni.value = '';
  phoneNumber.value = '';
}

const unregisterMember = async () => {
  if (!window.confirm('Se eliminaran los datos del ciudadano de esta cedula. Esta seguro de que desea continuar?')) {
    return;
  }

  try {
    await apiUnregisterMember(dni.value, phoneNumber.value);
    toast.success('Tus datos fueron eliminados.');
    resetForm();
  } catch (err) {
    const axiosError = err as AxiosError;
    if (axiosError.response && axiosError.response.status === 404) {
      toast.error('No esta registrado como afiliado del PED');
      resetForm();
    } else if (axiosError.response && axiosError.response.status === 403) {
      toast.error('El telefono no coincide con el registrado');
    } else {
      FormHelpers.handleAxiosError(unregisterMemberForm.value, axiosError);
    }
  }
}

</script>

<style scoped>
#container {
  text-align: left;
  position: absolute;
  left: 0;
  right: 0;
  top: 10%;
  /*transform: translateY(-50%);*/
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
