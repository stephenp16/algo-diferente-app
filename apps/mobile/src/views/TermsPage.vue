<template>
  <ion-page>
    <ion-header :translucent="true">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-menu-button color="primary"></ion-menu-button>
        </ion-buttons>
        <ion-title>Términos y condiciones</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content :fullscreen="true">
      <div id="container" class="ion-padding">
        <TermsAndConditions />
      </div>

      <ion-fab slot="fixed" vertical="top" horizontal="end" :edge="true">
        <ion-fab-button @click.prevent="goBack" color="warning">
          <ion-icon :icon="close"></ion-icon>
        </ion-fab-button>
      </ion-fab>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { IonButtons, IonContent, IonHeader, IonMenuButton, IonPage, IonTitle, IonToolbar, IonFab, IonFabButton, IonIcon } from '@ionic/vue';
import { close } from 'ionicons/icons';
import TermsAndConditions from "@/views/TermsAndConditions.vue";
import router from "@/router";

const goBack = () => {
  // @ts-expect-error silent this error
  router.pushPreviousUrl();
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
