export type AppRole = 'user' | 'seller' | 'moderator' | 'admin';

export interface UserProfile {
  id: string;
  username: string | null;
  full_name: string;
  bio: string;
  city: string;
  avatar_url: string | null;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserRoleRecord {
  user_id: string;
  role: AppRole;
  assigned_at: string;
  updated_at: string;
}

export interface EditableProfileInput {
  username: string | null;
  full_name: string;
  bio: string;
  city: string;
}
