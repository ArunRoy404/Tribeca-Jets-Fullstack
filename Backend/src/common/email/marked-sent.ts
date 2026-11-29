/** Immutable recovery receipt: only the owning service may restore a document. */
export interface MarkedSent {
  kind: 'QUOTE' | 'ITINERARY' | 'INVOICE';
  id: string;
  label: string;
  before: { status?: string; sentAt?: string | null; sentById?: string | null; issuedAt?: string | null };
  after: { sentAt?: string; updatedAt: string };
}
export interface SendFailure {
  emailId: string;
  senderId: string | null;
  reason: string;
}
