export type AppRole = 'user' | 'moderator' | 'admin';

export type VerifiedFlags = {
  email?: boolean;
  phone?: boolean;
  identity?: boolean;
};

export type ProductCondition = 'new_tag' | 'like_new' | 'good' | 'fair';
export type DeliveryMode = 'pickup' | 'shipping' | 'both';
export type ProductStatus =
  | 'draft'
  | 'active'
  | 'reserved'
  | 'sold'
  | 'archived'
  | 'removed';
export type ProductMediaType = 'image' | 'video';

export type ProfileRow = {
  id: string;
  username: string;
  full_name: string;
  avatar_url: string | null;
  bio: string;
  city: string;
  verified_flags: VerifiedFlags;
  created_at: string;
  updated_at: string;
};

export type ProfileUpdate = {
  username?: string;
  full_name?: string;
  avatar_url?: string | null;
  bio?: string;
  city?: string;
};

export type UserRoleRow = {
  user_id: string;
  role: AppRole;
  created_at: string;
};

export type CategoryRow = {
  id: number;
  slug: string;
  name: string;
  icon: string;
  sort_order: number;
  created_at: string;
};

export type ProductRow = {
  id: string;
  seller_id: string;
  category_id: number;
  slug: string;
  title: string;
  description: string;
  brand: string;
  condition: ProductCondition;
  price_minor: number;
  currency_code: string;
  stock_qty: number;
  city: string;
  delivery_mode: DeliveryMode;
  status: ProductStatus;
  views_count: number;
  likes_count: number;
  created_at: string;
  updated_at: string;
};

export type ProductInsert = {
  seller_id: string;
  category_id: number;
  slug: string;
  title: string;
  description: string;
  brand?: string;
  condition: ProductCondition;
  price_minor: number;
  currency_code?: string;
  stock_qty?: number;
  city?: string;
  delivery_mode?: DeliveryMode;
  status?: 'draft' | 'active';
};

export type ProductUpdate = {
  category_id?: number;
  title?: string;
  description?: string;
  brand?: string;
  condition?: ProductCondition;
  price_minor?: number;
  currency_code?: string;
  stock_qty?: number;
  city?: string;
  delivery_mode?: DeliveryMode;
  status?: ProductStatus;
};

export type ProductMediaRow = {
  id: string;
  product_id: string;
  media_type: ProductMediaType;
  full_url: string;
  thumb_url: string | null;
  poster_url: string | null;
  storage_key: string;
  size_bytes: number | null;
  duration_sec: number | null;
  sort_order: number;
  created_at: string;
};

export type ProductMediaInsert = {
  product_id: string;
  media_type: ProductMediaType;
  full_url: string;
  thumb_url?: string | null;
  poster_url?: string | null;
  storage_key: string;
  size_bytes?: number | null;
  duration_sec?: number | null;
  sort_order?: number;
};

export type ProductMediaUpdate = {
  sort_order?: number;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: {
          id: string;
          username: string;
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
          created_at?: string;
        };
        Update: {
          role?: AppRole;
        };
        Relationships: [];
      };
      categories: {
        Row: CategoryRow;
        Insert: {
          slug: string;
          name: string;
          icon?: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          slug?: string;
          name?: string;
          icon?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      products: {
        Row: ProductRow;
        Insert: ProductInsert;
        Update: ProductUpdate;
        Relationships: [
          {
            foreignKeyName: 'products_seller_id_fkey';
            columns: ['seller_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'products_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      product_media: {
        Row: ProductMediaRow;
        Insert: ProductMediaInsert;
        Update: ProductMediaUpdate;
        Relationships: [
          {
            foreignKeyName: 'product_media_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
