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

export type CheckoutGroupStatus =
  | 'pending_payment'
  | 'paid'
  | 'partially_refunded'
  | 'refunded'
  | 'cancelled';

export type OrderStatus =
  | 'pending_payment'
  | 'paid_held'
  | 'shipped'
  | 'delivered_confirmed'
  | 'disputed'
  | 'released'
  | 'refunded'
  | 'cancelled';

export type OrderDeliveryMode = 'pickup' | 'shipping';

export type LedgerAccountType =
  | 'asset'
  | 'liability'
  | 'revenue'
  | 'seller_payable';

export type JournalEntryType =
  | 'payment_held'
  | 'order_released'
  | 'order_refunded'
  | 'adjustment';

export type OrderItemSnapshot = {
  slug: string;
  title: string;
  brand: string;
  condition: ProductCondition;
  city: string;
  cover_thumb_url: string | null;
  cover_full_url: string | null;
};

export type CheckoutGroupRow = {
  id: string;
  buyer_id: string;
  total_buyer_minor: number;
  currency_code: string;
  status: CheckoutGroupStatus;
  created_at: string;
  updated_at: string;
};

export type OrderRow = {
  id: string;
  order_number: string;
  checkout_group_id: string;
  buyer_id: string;
  seller_id: string;
  subtotal_minor: number;
  buyer_fee_minor: number;
  seller_fee_minor: number;
  total_buyer_minor: number;
  seller_net_minor: number;
  currency_code: string;
  delivery_mode: OrderDeliveryMode;
  status: OrderStatus;
  pickup_code_hash: string | null;
  pickup_pin_attempts: number;
  pickup_pin_locked_until: string | null;
  shipping_carrier: string | null;
  shipping_tracking_code: string | null;
  shipping_proof_path: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  auto_release_at: string | null;
  released_at: string | null;
  created_at: string;
  updated_at: string;
};

export type OrderItemRow = {
  id: string;
  order_id: string;
  product_id: string;
  quantity: number;
  unit_price_minor: number;
  line_total_minor: number;
  product_snapshot: OrderItemSnapshot;
  created_at: string;
};

export type OrderPickupSecretRow = {
  order_id: string;
  buyer_id: string;
  pin_code: string;
  qr_payload: string;
  created_at: string;
};

export type LedgerAccountRow = {
  id: string;
  code: string;
  owner_id: string | null;
  account_type: LedgerAccountType;
  currency_code: string;
  created_at: string;
};

export type JournalEntryRow = {
  id: string;
  idempotency_key: string;
  order_id: string | null;
  entry_type: JournalEntryType;
  description: string;
  reversal_of_id: string | null;
  created_at: string;
};

export type PostingRow = {
  id: number;
  journal_entry_id: string;
  account_id: string;
  currency_code: string;
  amount_minor: number;
  created_at: string;
};

export type CreateCheckoutItemInput = {
  product_id: string;
  quantity: number;
  delivery_mode: OrderDeliveryMode;
};

export type CreateCheckoutAtomicResult = {
  checkout_group_id: string;
  order_ids: string[];
  orders_count: number;
  total_buyer_minor: number;
};

export type ConfirmSandboxPaymentResult = {
  checkout_group_id: string;
  status: 'paid';
  orders_paid: number;
};

export type CancelPendingOrderResult = {
  order_id: string;
  status: 'cancelled';
};

export type ReleaseOrderFundsResult = {
  order_id: string;
  order_number: string;
  status: 'released';
  seller_net_minor: number;
  journal_entry_id: string;
};

export type VerifyPickupPinSuccess = ReleaseOrderFundsResult & {
  ok: true;
};

export type VerifyPickupPinFailure = {
  ok: false;
  code: 'invalid_format' | 'invalid_pin' | 'locked';
  error: string;
  remaining_attempts?: number;
  locked_until?: string;
};

export type VerifyPickupPinResult =
  | VerifyPickupPinSuccess
  | VerifyPickupPinFailure;

export type MarkOrderShippedResult = {
  order_id: string;
  status: 'shipped';
  auto_release_at: string;
};

export type MarkShippingDeliveredResult = {
  order_id: string;
  status: 'delivered_confirmed';
  auto_release_at: string;
};

export type OrderLedgerAuditRow = {
  journal_entry_id: string;
  entry_type: JournalEntryType;
  description: string;
  entry_created_at: string;
  posting_id: number;
  account_code: string;
  account_type: LedgerAccountType;
  currency_code: string;
  amount_minor: number;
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
      checkout_groups: {
        Row: CheckoutGroupRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'checkout_groups_buyer_id_fkey';
            columns: ['buyer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      orders: {
        Row: OrderRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'orders_checkout_group_id_fkey';
            columns: ['checkout_group_id'];
            isOneToOne: false;
            referencedRelation: 'checkout_groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_buyer_id_fkey';
            columns: ['buyer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'orders_seller_id_fkey';
            columns: ['seller_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      order_items: {
        Row: OrderItemRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'order_items_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_items_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
        ];
      };
      order_pickup_secrets: {
        Row: OrderPickupSecretRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'order_pickup_secrets_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_pickup_secrets_buyer_id_fkey';
            columns: ['buyer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      ledger_accounts: {
        Row: LedgerAccountRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'ledger_accounts_owner_id_fkey';
            columns: ['owner_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      journal_entries: {
        Row: JournalEntryRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'journal_entries_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'journal_entries_reversal_of_id_fkey';
            columns: ['reversal_of_id'];
            isOneToOne: false;
            referencedRelation: 'journal_entries';
            referencedColumns: ['id'];
          },
        ];
      };
      postings: {
        Row: PostingRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'postings_journal_entry_id_fkey';
            columns: ['journal_entry_id'];
            isOneToOne: false;
            referencedRelation: 'journal_entries';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'postings_account_id_currency_code_fkey';
            columns: ['account_id', 'currency_code'];
            isOneToOne: false;
            referencedRelation: 'ledger_accounts';
            referencedColumns: ['id', 'currency_code'];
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
      create_checkout_atomic: {
        Args: {
          p_items: CreateCheckoutItemInput[];
        };
        Returns: CreateCheckoutAtomicResult;
      };
      confirm_sandbox_payment_atomic: {
        Args: {
          p_checkout_group_id: string;
        };
        Returns: ConfirmSandboxPaymentResult;
      };
      cancel_pending_order_atomic: {
        Args: {
          p_order_id: string;
        };
        Returns: CancelPendingOrderResult;
      };
      verify_pickup_pin_atomic: {
        Args: {
          p_order_id: string;
          p_pin: string;
        };
        Returns: VerifyPickupPinResult;
      };
      mark_order_shipped_atomic: {
        Args: {
          p_order_id: string;
          p_carrier: string;
          p_tracking_code: string;
          p_proof_path: string;
        };
        Returns: MarkOrderShippedResult;
      };
      mark_shipping_delivered_atomic: {
        Args: {
          p_order_id: string;
        };
        Returns: MarkShippingDeliveredResult;
      };
      confirm_delivery_and_release_atomic: {
        Args: {
          p_order_id: string;
        };
        Returns: ReleaseOrderFundsResult;
      };
      get_order_ledger_audit: {
        Args: {
          p_order_id: string;
        };
        Returns: OrderLedgerAuditRow[];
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
