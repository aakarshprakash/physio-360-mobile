import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Linking } from 'react-native';
import { api } from './api';
import type { Tone } from './theme';

export const ENQUIRY_TONES: Record<string, Tone> = { new: 'info', contacted: 'primary', follow_up: 'warning', converted: 'success', lost: 'neutral' };
export const SOURCE_LABELS: Record<string, string> = { walk_in: 'Walk-in', phone: 'Phone', website: 'Website', whatsapp: 'WhatsApp', referral: 'Referral', social: 'Social media', other: 'Other' };
export const digits = (phone: string) => phone.replace(/\D/g, '');

/** Logs the call or WhatsApp on the enquiry, then opens the app: one tap does both. */
export function useContact(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ type, phone }: { type: 'call' | 'whatsapp'; phone: string }) => {
      await Linking.openURL(type === 'call' ? `tel:${digits(phone)}` : `https://wa.me/${digits(phone)}`);
      await api.post(`/enquiries/${id}/activities`, { type });
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['enquiries'] }),
  });
}

