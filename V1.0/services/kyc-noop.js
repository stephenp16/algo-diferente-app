/**
 * KYC No-Op provider - default cuando KYC_PROVIDER=none.
 *
 * No ejecuta ML. Devuelve estructuras vacias para que el caller pueda
 * guardar las imagenes y crear la verificacion en estado PENDING para
 * revision manual.
 */
module.exports = {
  isEnabled: () => false,
  providerName: () => 'noop',

  async ocrCedula(_buffer) {
    return {
      dni: null,
      firstName: null,
      lastName: null,
      birthDate: null,
      gender: null,
      confidence: 0,
      skipped: true
    };
  },

  async detectFaces(_buffer) {
    return { faceCount: 0, boundingBox: null, skipped: true };
  },

  async compareFaces(_selfieBuffer, _idPhotoBuffer) {
    return { similarity: 0, match: false, skipped: true };
  },

  async checkLiveness(_selfieBuffer) {
    return { isLive: false, confidence: 0, skipped: true };
  }
};
