import { DisputeReason, DisputeStatus } from '../types/disputes.types';

export const DISPUTE_REASON_OPTIONS: {
  value: DisputeReason;
  label: string;
  hint: string;
}[] = [
  {
    value: 'item_not_as_described',
    label: 'Item Not as Described',
    hint: 'Wrong size, color, or condition mismatch',
  },
  {
    value: 'damaged_item',
    label: 'Damaged Item',
    hint: 'Tears, stains, or defects not disclosed',
  },
  {
    value: 'fake_brand',
    label: 'Counterfeit / Fake Brand',
    hint: 'Item does not match claimed brand authenticity',
  },
  {
    value: 'missing_item',
    label: 'Missing Item',
    hint: 'Part of bundle or promised item was missing',
  },
  {
    value: 'never_shipped',
    label: 'Never Shipped / No-Show',
    hint: 'Partner failed to ship or complete meetup',
  },
  {
    value: 'other',
    label: 'Other Issue',
    hint: 'Any other swap or conduct concern',
  },
];

export const DISPUTE_STATUS_META: Record<
  DisputeStatus,
  { label: string; bg: string; text: string; isResolved: boolean }
> = {
  opened: {
    label: 'Opened',
    bg: '#FDF6E9',
    text: '#B88232',
    isResolved: false,
  },
  under_review: {
    label: 'Under Admin Review',
    bg: '#EFF6FF',
    text: '#1D4ED8',
    isResolved: false,
  },
  resolved_cancel_swap: {
    label: 'Resolved • Swap Cancelled',
    bg: '#E8EFE9',
    text: '#2D4A3E',
    isResolved: true,
  },
  resolved_dismissed: {
    label: 'Resolved • Dismissed',
    bg: '#F4F1EA',
    text: '#57534E',
    isResolved: true,
  },
  resolved_warning_issued: {
    label: 'Resolved • Warning Issued',
    bg: '#FEF3C7',
    text: '#92400E',
    isResolved: true,
  },
  resolved_block_user: {
    label: 'Resolved • User Blocked',
    bg: '#FEE2E2',
    text: '#B91C1C',
    isResolved: true,
  },
};

export function getReasonLabel(reason: string): string {
  const match = DISPUTE_REASON_OPTIONS.find((opt) => opt.value === reason);
  return match ? match.label : reason.replace(/_/g, ' ');
}
