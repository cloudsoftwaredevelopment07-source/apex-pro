export type AppRole = 'user' | 'seller' | 'moderator' | 'admin';

export type VerifiedFlags = {
  email?: boolean;
  phone?: boolean;
  identity?: boolean;
  seller?: boolean;
  [key: string]: boolean | undefined;
};

export type ProfileRow = {
  id: string;
  username: string | null;
  full_name: string;
  avatar_url: string | null;
  bio: string;
  city: string;
  verified_flags: VerifiedFlags;
  created_at: string;
  updated_at: string;
};

export type ProfileUpdate = {
  username?: string | null;
  full_name?: string;
  avatar_url?: string | null;
  bio?: string;
  city?: string;
};

export type UserRoleRow = {
  user_id: string;
  role: AppRole;
  assigned_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: {
          id: string;
          username?: string | null;
          full_name?: string;
          avatar_url?: string | null;
          bio?: string;
          city?: string;
          verified_flags?: VerifiedFlags;
          created_at?: string;
          updated_at?: string;
        };
        Update: ProfileUpdate;
        Relationships: [];
      };
      user_roles: {
        Row: UserRoleRow;
        Insert: {
          user_id: string;
          role?: AppRole;
          assigned_at?: string;
          updated_at?: string;
        };
        Update: {
          role?: AppRole;
          assigned_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      app_role: AppRole;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
