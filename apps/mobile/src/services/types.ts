/**
 * Tipos compartidos del cliente movil.
 */

export interface Province {
  jce_id: number;
  name: string;
}

export interface Municipality {
  jce_id: number;
  name: string;
}

export interface College {
  jce_id: number;
  code?: string;
  description?: string;
  enclosure_address?: string;
}

export interface Citizen {
  dni: string;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  sex_type: 'male' | 'female' | null;
  province: Province | null;
  municipality: Municipality | null;
  college: College | null;
}

export interface SocialMedia {
  facebook?: string;
  instagram?: string;
  tiktok?: string;
  x?: string;
  whatsapp?: string;
  linkedin?: string;
  youtube?: string;
}

export interface MemberRegisterPayload {
  dni: string;
  phone_number: string;
  email?: string | null;
  residence_country?: string | null;
  residence_province?: string | null;
  residence_municipality?: string | null;
  residence_sector?: string | null;
  residence_address?: string | null;
  residence_postal_code?: string | null;
  wants_to_be_delegate?: boolean;
  registered_from_country?: string | null;
  registered_from_platform?: 'mobile_app' | 'web_spa' | 'admin';
  terms_ok: boolean;
  privacy_ok: boolean;
  terms_version?: string;
  privacy_version?: string;
  social_media?: SocialMedia;
}

export interface MemberRegisterResponse {
  message: string;
  member_id: string;
  citizen_id: string;
  first_name?: string;
  last_name?: string;
}

export interface ApiFieldErrors {
  [field: string]: string[];
}

export interface ApiErrorResponse {
  message: string;
  errors?: ApiFieldErrors;
}
