/**
 * Konfigurasi koneksi Cloud Firestore (Pull / Read-Only via REST API v1)
 * Sumber kebenaran terpusat bersama DILOC Editor.
 */
const DILOC_FIREBASE_CONFIG = {
  projectId: 'urea1b-project-database',
  apiKey: '',
  collectionName: 'diloc_master_parameter',
  docMap: {
    operator1: 'oplap_1',
    operator2: 'oplap_2',
    operator3: 'oplap_3'
  },
  adminCollectionName: 'diloc_admin_mode',
  adminDocMap: {
    operator1: 'OPERATOR 1',
    operator2: 'OPERATOR 2',
    operator3: 'OPERATOR 3'
  }
};
