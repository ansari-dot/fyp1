import { apiClient } from '@/services/api/apiClient';
import { FALLBACK_AVATAR_IMAGE, resolveImageSource } from '@/services/api/itemMapper';
import { DISPUTE_STATUS_META, getReasonLabel } from '../constants/disputes.constants';
import {
  DisputeEvidenceItem,
  DisputeReason,
  DisputeRecord,
  DisputeStatus,
  PickedEvidencePhoto,
} from '../types/disputes.types';

function mapEvidence(raw: any): DisputeEvidenceItem {
  return {
    id: String(raw.id),
    url: String(raw.url || ''),
    uploaderName: String(raw.uploader?.name || 'Participant'),
    caption: raw.caption || null,
    createdAt: raw.createdAt ? new Date(raw.createdAt).toLocaleDateString() : '',
  };
}

function mapDispute(raw: any): DisputeRecord {
  const status: DisputeStatus = raw.status || 'opened';
  const meta = DISPUTE_STATUS_META[status] || DISPUTE_STATUS_META.opened;
  const reason: DisputeReason = raw.reason || 'other';

  return {
    id: String(raw.id),
    swapRequestId: Number(raw.swapRequestId || raw.swapRequest?.id || 0),
    reason,
    reasonLabel: getReasonLabel(reason),
    description: String(raw.description || ''),
    status,
    statusLabel: meta.label,
    isResolved: meta.isResolved,
    resolutionNotes: raw.resolutionNotes || null,
    resolvedByName: raw.resolver?.name || null,
    resolvedAt: raw.resolvedAt ? new Date(raw.resolvedAt).toLocaleDateString() : null,
    initiator: {
      id: Number(raw.initiator?.id || raw.initiatorId || 0),
      name: String(raw.initiator?.name || 'Initiator'),
      avatar: resolveImageSource(raw.initiator?.profileImage, FALLBACK_AVATAR_IMAGE),
    },
    respondent: {
      id: Number(raw.respondent?.id || raw.respondentId || 0),
      name: String(raw.respondent?.name || 'Respondent'),
      avatar: resolveImageSource(raw.respondent?.profileImage, FALLBACK_AVATAR_IMAGE),
    },
    senderItemTitle: raw.swapRequest?.senderItem?.title || undefined,
    receiverItemTitle: raw.swapRequest?.receiverItem?.title || undefined,
    evidences: Array.isArray(raw.evidences) ? raw.evidences.map(mapEvidence) : [],
    createdAt: raw.createdAt ? new Date(raw.createdAt).toLocaleDateString() : '',
  };
}

export class DisputesService {
  public static async listMyDisputes(): Promise<DisputeRecord[]> {
    const rows = await apiClient.get<any[]>('/disputes?limit=50');
    if (!Array.isArray(rows)) return [];
    return rows.map(mapDispute);
  }

  public static async getDisputeById(disputeId: string): Promise<DisputeRecord> {
    const raw = await apiClient.get<any>(`/disputes/${disputeId}`);
    return mapDispute(raw);
  }

  public static async createDispute(payload: {
    swapRequestId: number;
    reason: DisputeReason;
    description: string;
    photos?: PickedEvidencePhoto[];
  }): Promise<DisputeRecord> {
    const form = new FormData();
    form.append('swapRequestId', String(payload.swapRequestId));
    form.append('reason', payload.reason);
    form.append('description', payload.description.trim());

    if (Array.isArray(payload.photos)) {
      payload.photos.slice(0, 5).forEach((photo) => {
        form.append('images', {
          uri: photo.uri,
          name: photo.name,
          type: photo.type,
        } as any);
      });
    }

    const raw = await apiClient.post<any>('/disputes', form);
    return mapDispute(raw);
  }

  public static async addEvidence(
    disputeId: string,
    photos: PickedEvidencePhoto[],
    caption?: string
  ): Promise<DisputeRecord> {
    const form = new FormData();
    if (caption?.trim()) {
      form.append('caption', caption.trim());
    }
    photos.slice(0, 5).forEach((photo) => {
      form.append('images', {
        uri: photo.uri,
        name: photo.name,
        type: photo.type,
      } as any);
    });

    const raw = await apiClient.post<any>(`/disputes/${disputeId}/evidence`, form);
    return mapDispute(raw);
  }
}
