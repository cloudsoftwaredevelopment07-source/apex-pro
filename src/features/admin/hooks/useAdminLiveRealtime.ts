import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseClient, supabaseConfigStatus } from '../../../lib/supabase';

export interface AdminLiveRealtimeState {
  isLive: boolean;
  lastEventAt: string | null;
}

export function useAdminLiveRealtime(enabled: boolean): AdminLiveRealtimeState {
  const queryClient = useQueryClient();
  const [isLive, setIsLive] = useState(false);
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !supabaseConfigStatus.isConfigured) {
      setIsLive(false);
      return;
    }

    const client = getSupabaseClient();
    let cancelled = false;
    let activeChannel: RealtimeChannel | null = null;

    const refreshAllDisputeQueries = () => {
      setLastEventAt(new Date().toISOString());
      void queryClient.invalidateQueries({ queryKey: ['admin-disputes'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-open-disputes-count'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard-snapshot'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      void queryClient.invalidateQueries({ queryKey: ['dispute-evidence'] });
    };

    const refreshStatsQueries = () => {
      setLastEventAt(new Date().toISOString());
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard-snapshot'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    };

    async function subscribe() {
      try {
        await client.realtime.setAuth();
      } catch {
        // Proceed gracefully if auth handshake fails transiently
      }
      if (cancelled) return;

      const channel = client
        .channel('admin:live', {
          config: { private: true },
        })
        .on('broadcast', { event: 'dispute_opened' }, refreshAllDisputeQueries)
        .on('broadcast', { event: 'dispute_updated' }, refreshAllDisputeQueries)
        .on('broadcast', { event: 'dispute_resolved' }, refreshAllDisputeQueries)
        .on('broadcast', { event: 'stats_updated' }, refreshStatsQueries);

      activeChannel = channel;

      channel.subscribe((status) => {
        if (cancelled) return;
        setIsLive(status === 'SUBSCRIBED');
      });
    }

    void subscribe();

    return () => {
      cancelled = true;
      setIsLive(false);
      if (activeChannel) {
        void client.removeChannel(activeChannel);
      }
    };
  }, [enabled, queryClient]);

  return { isLive, lastEventAt };
}
