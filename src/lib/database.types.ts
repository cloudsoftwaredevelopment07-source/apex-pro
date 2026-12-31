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
  rating_avg: number;
  rating_count: number;
  is_suspended: boolean;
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

export type ChatParticipantRole = 'buyer' | 'seller';
export type ChatMessageType = 'text' | 'image' | 'offer' | 'system_event';
export type ChatOfferStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'countered'
  | 'expired'
  | 'converted';

export type ChatImagePayload = {
  storage_path?: string;
  width?: number;
  height?: number;
  size_bytes?: number;
};

export type ChatOfferPayload = {
  offer_id: string;
  amount_minor: number;
  original_price_minor: number;
  currency_code: string;
  proposer_id: string;
  recipient_id: string;
  status: ChatOfferStatus;
  expires_at: string;
  is_counter?: boolean;
  order_id?: string | null;
};

export type ChatSystemEventPayload = {
  event?: string;
  offer_id?: string;
  order_id?: string;
  order_number?: string;
  amount_minor?: number;
};

export type ChatRow = {
  id: string;
  product_id: string;
  buyer_id: string;
  seller_id: string;
  order_id: string | null;
  last_seq: number;
  last_message_at: string;
  last_message_preview: string;
  last_message_sender_id: string | null;
  created_at: string;
  updated_at: string;
};

export type ChatParticipantRow = {
  chat_id: string;
  user_id: string;
  role: ChatParticipantRole;
  delivered_up_to_seq: number;
  read_up_to_seq: number;
  muted: boolean;
  joined_at: string;
  updated_at: string;
};

export type ChatMessageRow = {
  id: string;
  chat_id: string;
  seq: number;
  sender_id: string;
  client_msg_id: string;
  message_type: ChatMessageType;
  body: string;
  payload: Record<string, unknown>;
  flagged_risk: boolean;
  created_at: string;
};

export type ChatOfferRow = {
  id: string;
  chat_id: string;
  product_id: string;
  message_id: string | null;
  proposer_id: string;
  recipient_id: string;
  amount_minor: number;
  currency_code: string;
  status: ChatOfferStatus;
  order_id: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
};

export type GetOrCreateChatResult = {
  chat_id: string;
  created: boolean;
  buyer_id: string;
  seller_id: string;
};

export type AdvanceChatCursorResult = {
  chat_id: string;
  delivered_up_to_seq: number;
  read_up_to_seq: number;
};

export type CreateChatOfferResult = {
  offer_id: string;
  message: ChatMessageRow;
};

export type RespondChatOfferResult = {
  offer_id: string;
  status: ChatOfferStatus;
  counter_offer_id: string | null;
  message: ChatMessageRow;
};

export type CreateOfferCheckoutResult = {
  checkout_group_id: string;
  order_id: string;
  order_number: string;
  total_buyer_minor: number;
};

export type ReviewerRole = 'buyer' | 'seller';

export type TelemetryEventType =
  | 'impression'
  | 'dwell'
  | 'detail_view'
  | 'like'
  | 'chat_start'
  | 'offer'
  | 'purchase'
  | 'quick_skip';

export type FeedReason = 'similar' | 'for_you' | 'new_explore' | 'trending';

export type ReviewRow = {
  id: string;
  order_id: string;
  reviewer_id: string;
  reviewee_id: string;
  reviewer_role: ReviewerRole;
  rating: number;
  comment: string;
  created_at: string;
};

export type UserEventRow = {
  id: number;
  user_id: string | null;
  session_id: string;
  product_id: string;
  category_id: number;
  event_type: TelemetryEventType;
  dwell_ms: number | null;
  weight: number;
  created_at: string;
};

export type UserCategoryAffinityRow = {
  user_id: string;
  category_id: number;
  affinity_score: number;
  interactions_count: number;
  updated_at: string;
};

export type ItemCooccurrenceRow = {
  product_a: string;
  product_b: string;
  cooccurrence_score: number;
  updated_at: string;
};

export type CreateOrderReviewResult = {
  review_id: string;
  order_id: string;
  reviewee_id: string;
  rating: number;
  rating_avg: number;
  rating_count: number;
};

export type TelemetryEventInput = {
  product_id: string;
  event_type: TelemetryEventType;
  dwell_ms?: number | null;
};

export type IngestUserEventsBatchResult = {
  inserted: number;
  views_bumped: number;
};

export type PersonalizedFeedRow = {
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
  seller_rating_avg: number;
  seller_rating_count: number;
  category_slug: string;
  category_name: string;
  cover_thumb_url: string | null;
  cover_full_url: string | null;
  has_video: boolean;
  feed_score: number;
  feed_reason: FeedReason;
};

export type SimilarProductRow = {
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
  match_score: number;
};

export type DisputeReason =
  | 'not_received'
  | 'damaged'
  | 'not_as_described'
  | 'wrong_item'
  | 'other';

export type DisputeStatus = 'open' | 'under_review' | 'resolved';

export type DisputeResolution =
  | 'release_to_seller'
  | 'refund_buyer'
  | 'partial_refund';

export type AdminAuditTargetType =
  | 'dispute'
  | 'order'
  | 'product'
  | 'user'
  | 'system';

export type DisputeRow = {
  id: string;
  order_id: string;
  opened_by: string;
  buyer_id: string;
  seller_id: string;
  reason: DisputeReason;
  description: string;
  status: DisputeStatus;
  resolution: DisputeResolution | null;
  refund_minor: number | null;
  resolution_notes: string;
  resolved_by: string | null;
  sla_due_at: string;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
};

export type DisputeEvidenceRow = {
  id: string;
  dispute_id: string;
  submitted_by: string;
  note: string;
  storage_path: string | null;
  created_at: string;
};

export type AdminAuditLogRow = {
  id: number;
  admin_id: string;
  action: string;
  target_type: AdminAuditTargetType;
  target_id: string;
  reason: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type PlatformLiveStatsRow = {
  id: number;
  total_users: number;
  active_products: number;
  open_disputes: number;
  gmv_minor: number;
  protected_holding_minor: number;
  fee_revenue_minor: number;
  flagged_messages_7d: number;
  updated_at: string;
};

export type OpenOrderDisputeResult = {
  dispute_id: string;
  order_id: string;
  status: 'open';
  sla_due_at: string;
};

export type AddDisputeEvidenceResult = {
  evidence_id: string;
  dispute_id: string;
};

export type AdminResolveDisputeResult = {
  dispute_id: string;
  order_id: string;
  resolution: DisputeResolution;
  refund_minor: number;
  journal_entry_id: string;
};

export type AdminModerateProductResult = {
  product_id: string;
  previous_status: ProductStatus;
  status: 'active' | 'archived' | 'removed';
};

export type AdminUpdateUserGovernanceResult = {
  user_id: string;
  role: AppRole;
  verified_flags: VerifiedFlags;
  is_suspended: boolean;
};

export type AdminDashboardMetrics = {
  total_users: number;
  active_products: number;
  total_orders: number;
  paid_held_orders: number;
  disputed_orders: number;
  released_orders: number;
  open_disputes: number;
  overdue_disputes: number;
  gmv_minor: number;
  protected_holding_minor: number;
  fee_revenue_minor: number;
  flagged_messages_7d: number;
  pin_locked_orders: number;
};

export type AdminFlaggedMessageAlert = {
  id: string;
  chat_id: string;
  body: string;
  created_at: string;
  sender_username: string;
};

export type AdminPinLockoutAlert = {
  order_id: string;
  order_number: string;
  pickup_pin_attempts: number;
  pickup_pin_locked_until: string | null;
  seller_username: string;
  buyer_username: string;
};

export type AdminCollusionPairAlert = {
  buyer_id: string;
  seller_id: string;
  buyer_username: string;
  seller_username: string;
  orders_7d: number;
  total_minor_7d: number;
};

export type AdminDashboardSnapshot = {
  metrics: AdminDashboardMetrics;
  alerts: {
    flagged_messages: AdminFlaggedMessageAlert[];
    pin_lockouts: AdminPinLockoutAlert[];
    collusion_pairs: AdminCollusionPairAlert[];
  };
  generated_at: string;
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
          rating_avg?: number;
          rating_count?: number;
          is_suspended?: boolean;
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
      chats: {
        Row: ChatRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'chats_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chats_buyer_id_fkey';
            columns: ['buyer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chats_seller_id_fkey';
            columns: ['seller_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chats_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chats_last_message_sender_id_fkey';
            columns: ['last_message_sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      chat_participants: {
        Row: ChatParticipantRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'chat_participants_chat_id_fkey';
            columns: ['chat_id'];
            isOneToOne: false;
            referencedRelation: 'chats';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_participants_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      messages: {
        Row: ChatMessageRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'messages_chat_id_fkey';
            columns: ['chat_id'];
            isOneToOne: false;
            referencedRelation: 'chats';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'messages_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      chat_offers: {
        Row: ChatOfferRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'chat_offers_chat_id_fkey';
            columns: ['chat_id'];
            isOneToOne: false;
            referencedRelation: 'chats';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_offers_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_offers_message_id_fkey';
            columns: ['message_id'];
            isOneToOne: true;
            referencedRelation: 'messages';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_offers_proposer_id_fkey';
            columns: ['proposer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_offers_recipient_id_fkey';
            columns: ['recipient_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_offers_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      reviews: {
        Row: ReviewRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'reviews_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reviews_reviewer_id_fkey';
            columns: ['reviewer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reviews_reviewee_id_fkey';
            columns: ['reviewee_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      user_events: {
        Row: UserEventRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'user_events_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_events_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_events_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      user_category_affinity: {
        Row: UserCategoryAffinityRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'user_category_affinity_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_category_affinity_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      item_cooccurrence: {
        Row: ItemCooccurrenceRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'item_cooccurrence_product_a_fkey';
            columns: ['product_a'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'item_cooccurrence_product_b_fkey';
            columns: ['product_b'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
        ];
      };
      disputes: {
        Row: DisputeRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'disputes_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'disputes_opened_by_fkey';
            columns: ['opened_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'disputes_buyer_id_fkey';
            columns: ['buyer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'disputes_seller_id_fkey';
            columns: ['seller_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'disputes_resolved_by_fkey';
            columns: ['resolved_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      dispute_evidence: {
        Row: DisputeEvidenceRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'dispute_evidence_dispute_id_fkey';
            columns: ['dispute_id'];
            isOneToOne: false;
            referencedRelation: 'disputes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'dispute_evidence_submitted_by_fkey';
            columns: ['submitted_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      admin_audit_logs: {
        Row: AdminAuditLogRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: 'admin_audit_logs_admin_id_fkey';
            columns: ['admin_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      platform_live_stats: {
        Row: PlatformLiveStatsRow;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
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
      get_or_create_chat_atomic: {
        Args: {
          p_product_id: string | null;
          p_order_id?: string | null;
        };
        Returns: GetOrCreateChatResult;
      };
      send_chat_message_atomic: {
        Args: {
          p_chat_id: string;
          p_client_msg_id: string;
          p_message_type?: 'text' | 'image';
          p_body?: string;
          p_payload?: Record<string, unknown>;
        };
        Returns: ChatMessageRow;
      };
      advance_chat_cursor_atomic: {
        Args: {
          p_chat_id: string;
          p_delivered_seq?: number | null;
          p_read_seq?: number | null;
        };
        Returns: AdvanceChatCursorResult;
      };
      create_chat_offer_atomic: {
        Args: {
          p_chat_id: string;
          p_client_msg_id: string;
          p_amount_minor: number;
        };
        Returns: CreateChatOfferResult;
      };
      respond_chat_offer_atomic: {
        Args: {
          p_offer_id: string;
          p_action: 'accept' | 'reject' | 'counter';
          p_counter_amount_minor?: number | null;
          p_client_msg_id?: string | null;
        };
        Returns: RespondChatOfferResult;
      };
      create_offer_checkout_atomic: {
        Args: {
          p_offer_id: string;
          p_delivery_mode: OrderDeliveryMode;
        };
        Returns: CreateOfferCheckoutResult;
      };
      create_order_review_atomic: {
        Args: {
          p_order_id: string;
          p_rating: number;
          p_comment?: string;
        };
        Returns: CreateOrderReviewResult;
      };
      ingest_user_events_batch: {
        Args: {
          p_session_id: string;
          p_events: TelemetryEventInput[];
        };
        Returns: IngestUserEventsBatchResult;
      };
      get_personalized_feed: {
        Args: {
          p_session_category_weights?: Record<string, number>;
          p_category_slug?: string | null;
          p_offset?: number;
          p_limit?: number;
        };
        Returns: PersonalizedFeedRow[];
      };
      get_similar_products: {
        Args: {
          p_product_id: string;
          p_limit?: number;
        };
        Returns: SimilarProductRow[];
      };
      open_order_dispute_atomic: {
        Args: {
          p_order_id: string;
          p_reason: DisputeReason;
          p_description: string;
          p_evidence_paths?: string[];
        };
        Returns: OpenOrderDisputeResult;
      };
      add_dispute_evidence_atomic: {
        Args: {
          p_dispute_id: string;
          p_note: string;
          p_storage_path?: string | null;
        };
        Returns: AddDisputeEvidenceResult;
      };
      admin_resolve_dispute_atomic: {
        Args: {
          p_dispute_id: string;
          p_resolution: DisputeResolution;
          p_resolution_notes: string;
          p_refund_minor?: number | null;
        };
        Returns: AdminResolveDisputeResult;
      };
      admin_moderate_product_atomic: {
        Args: {
          p_product_id: string;
          p_new_status: 'active' | 'archived' | 'removed';
          p_reason: string;
        };
        Returns: AdminModerateProductResult;
      };
      admin_update_user_governance_atomic: {
        Args: {
          p_target_user_id: string;
          p_role?: AppRole | null;
          p_verified_flags?: VerifiedFlags | null;
          p_is_suspended?: boolean | null;
          p_reason?: string;
        };
        Returns: AdminUpdateUserGovernanceResult;
      };
      admin_get_dashboard_snapshot: {
        Args: Record<PropertyKey, never>;
        Returns: AdminDashboardSnapshot;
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
