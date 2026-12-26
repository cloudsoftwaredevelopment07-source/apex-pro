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
  title_normalized: string;
  search_vector: string | null;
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

export type ProductLikeRow = {
  user_id: string;
  product_id: string;
  created_at: string;
};

export type ProductLikeInsert = {
  user_id: string;
  product_id: string;
  created_at?: string;
};

export type SearchProductRow = {
  id: string;
  slug: string;
  title: string;
  price_minor: number;
  currency_code: string;
  condition: ProductCondition;
  city: string;
  delivery_mode: DeliveryMode;
  likes_count: number;
  views_count: number;
  created_at: string;
  seller_id: string;
  seller_username: string;
  seller_avatar_url: string | null;
  category_slug: string;
  category_name: string;
  cover_thumb_url: string | null;
  cover_full_url: string | null;
  has_video: boolean;
  relevance: number;
};

export type ReelFeedRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  price_minor: number;
  currency_code: string;
  condition: ProductCondition;
  city: string;
  delivery_mode: DeliveryMode;
  likes_count: number;
  created_at: string;
  seller_id: string;
  seller_username: string;
  seller_avatar_url: string | null;
  category_slug: string;
  category_name: string;
  video_url: string | null;
  poster_url: string | null;
  video_duration_sec: number | null;
  cover_full_url: string | null;
  cover_thumb_url: string | null;
  media_count: number;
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
      product_likes: {
        Row: ProductLikeRow;
        Insert: ProductLikeInsert;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'product_likes_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'product_likes_product_id_fkey';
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
      search_products: {
        Args: {
          p_query?: string | null;
          p_category_slug?: string | null;
          p_condition?: string | null;
          p_delivery_mode?: string | null;
          p_min_price_minor?: number | null;
          p_max_price_minor?: number | null;
          p_sort?: string;
          p_cursor_created_at?: string | null;
          p_cursor_id?: string | null;
          p_offset?: number;
          p_limit?: number;
        };
        Returns: SearchProductRow[];
      };
      get_reels_feed: {
        Args: {
          p_only_videos?: boolean;
          p_cursor_created_at?: string | null;
          p_cursor_id?: string | null;
          p_limit?: number;
        };
        Returns: ReelFeedRow[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
