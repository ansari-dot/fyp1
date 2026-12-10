import { ImageSourcePropType } from 'react-native';

export type DisputeReason =
  | 'item_not_as_described'
  | 'damaged_item'
  | 'fake_brand'
  | 'missing_item'
  | 'never_shipped'
  | 'other';

export type DisputeStatus =
  | 'opened'
  | 'under_review'
  | 'resolved_cancel_swap'
  | 'resolved_dismissed'
  | 'resolved_warning_issued'
  | 'resolved_block_user';

export interface DisputeEvidenceItem {
  id: string;
  url: string;
  uploaderName: string;
  caption?: string | null;
  createdAt: string;
}

export interface DisputeParty {
  id: number;
  name: string;
  avatar: ImageSourcePropType;
}

export interface DisputeRecord {
  id: string;
  swapRequestId: number;
  reason: DisputeReason;
  reasonLabel: string;
  description: string;
  status: DisputeStatus;
  statusLabel: string;
  isResolved: boolean;
  resolutionNotes?: string | null;
  resolvedByName?: string | null;
  resolvedAt?: string | null;
  initiator: DisputeParty;
  respondent: DisputeParty;
  senderItemTitle?: string;
  receiverItemTitle?: string;
  evidences: DisputeEvidenceItem[];
  createdAt: string;
}

export interface PickedEvidencePhoto {
  uri: string;
  name: string;
  type: string;
}
