'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Calculator,
  Calendar,
  Check,
  CreditCard,
  Edit2,
  MapPin,
  MessageSquarePlus,
  Phone,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { ModuleGuard } from '@/components/layout/AppShell';
import { Badge, Card, ConfirmDialog, getStageTone } from '@/components/common/ui';
import { LeadFormModal } from '@/components/forms/LeadFormModal';
import { useGraceStore } from '@/lib/repositories/grace-store';
import { calculatePaymentBreakdown } from '@/lib/business-rules/payment-calculator';
import { formatDate, formatDateTime, formatINR } from '@/lib/utils';

export default function LeadDetailPage() {
  return (
    <ModuleGuard module="leads">
      <LeadDetailContent />
    </ModuleGuard>
  );
}

function LeadDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    leads,
    projects,
    payments,
    paymentRules,
    activityLogs,
    can,
    addFollowUp,
    updateFollowUp,
    deleteFollowUp,
    updateLeadNotes,
    deleteLead,
    createProjectFromLead,
  } = useGraceStore();

  const lead = leads.find((l) => l.id === params.id);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [followUpSummary, setFollowUpSummary] = useState('');
  const [followUpChannel, setFollowUpChannel] = useState<
    'Phone' | 'Site Visit' | 'WhatsApp' | 'Office Meeting'
  >('Phone');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');

  // Inline Edit Follow-up State
  const [editingFuId, setEditingFuId] = useState<string | null>(null);
  const [editFuChannel, setEditFuChannel] = useState<
    'Phone' | 'Site Visit' | 'WhatsApp' | 'Office Meeting'
  >('Phone');
  const [editFuDate, setEditFuDate] = useState('');
  const [editFuNextDate, setEditFuNextDate] = useState('');
  const [editFuSummary, setEditFuSummary] = useState('');

  // Inline Edit Notes State
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');

  if (!lead) {
    return (
      <Card className="p-8 text-center max-w-lg mx-auto mt-8">
        <h1 className="text-lg font-semibold text-gst-forest">Lead Not Found</h1>
        <p className="text-xs text-gst-muted mt-1">
          The requested lead record ({params.id}) could not be located.
        </p>
        <Link
          href="/leads"
          className="inline-flex items-center gap-1.5 mt-4 px-4 py-2 rounded-lg bg-gst-primary text-gst-on-primary text-xs font-medium"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Leads</span>
        </Link>
      </Card>
    );
  }

  const linkedProject = projects.find((p) => p.leadId === lead.id);
  const linkedPayment = payments.find((p) => p.leadId === lead.id);
  const paymentBreakdown = linkedPayment
    ? calculatePaymentBreakdown(linkedPayment, paymentRules)
    : null;
  const salesActivity = activityLogs.filter((a) => a.recordId === lead.id);

  function handleAddFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!lead || !followUpSummary.trim()) return;
    addFollowUp(
      lead.id,
      followUpSummary.trim(),
      followUpChannel,
      nextFollowUpDate || undefined
    );
    setFollowUpSummary('');
    setNextFollowUpDate('');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/leads"
            className="p-2 rounded-lg border border-gst-border bg-gst-surface hover:bg-gst-light text-gst-forest"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-gst-forest">
                {lead.customerName}
              </h1>
              <Badge tone="green">{lead.salesStage}</Badge>
              <Badge tone="neutral">{lead.branch}</Badge>
            </div>
            <p className="text-xs text-gst-muted mt-0.5">
              Lead ID: <span className="font-mono">{lead.id}</span> &middot; {lead.systemCapacityKw} kW Rooftop System &middot; Quote:{' '}
              {lead.quoteOrderValue > 0 ? formatINR(lead.quoteOrderValue) : 'Pending BOM Costing'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!linkedProject) {
                createProjectFromLead(lead);
              }
              router.push(`/projects?leadId=${encodeURIComponent(lead.id)}&tab=bom`);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>{lead.quoteOrderValue > 0 ? 'BOM & Quote' : 'Calculate BOM & Quote'}</span>
          </button>
          {can('leads', 'edit') && (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Lead</span>
            </button>
          )}
          {can('leads', 'delete') && (
            <button
              type="button"
              onClick={() => setDeleteConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C84D4D] hover:bg-[#B03D3D] text-xs font-medium text-white cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Lead</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Customer Details & Notes */}
        <Card className="lg:col-span-5 p-5 space-y-4">
          <h2 className="text-base font-semibold text-gst-forest">
            Customer &amp; Lead Profile
          </h2>
          <div className="space-y-2.5 text-xs">
            <InfoRow icon={<Phone className="w-3.5 h-3.5" />} label="Phone" value={lead.phoneNumber} />
            <InfoRow icon={<MapPin className="w-3.5 h-3.5" />} label="Site Address" value={lead.address || `${lead.branch} Division`} />
            <InfoRow icon={<User className="w-3.5 h-3.5" />} label="Sales Owner" value={lead.salesOwnerName} />
            <InfoRow icon={<Calendar className="w-3.5 h-3.5" />} label="Lead Date" value={formatDate(lead.leadDate)} />
            <InfoRow icon={<Calendar className="w-3.5 h-3.5" />} label="Next Follow-up" value={formatDate(lead.nextFollowUpDate)} />
          </div>

          <div className="rounded-xl bg-gst-canvas border border-gst-border p-3.5 text-xs space-y-1.5">
            <div className="font-semibold text-gst-forest">Source &amp; Meter Info</div>
            <div className="text-gst-muted">
              Source: <span className="text-gst-ink font-medium">{lead.leadSource}</span>
            </div>
            {lead.referredBy && (
              <div className="text-gst-muted">
                Referred By:{' '}
                <span className="text-gst-ink font-medium">
                  {lead.referredBy} ({lead.referrerPhone})
                </span>
              </div>
            )}
            <div className="text-gst-muted">
              Name on Electricity Meter:{' '}
              <span className="text-gst-ink font-medium">
                {lead.currentNameOnElectricityMeter}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-gst-border p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-gst-forest">Notes</div>
              {can('leads', 'edit') && !editingNotes && (
                <button
                  type="button"
                  onClick={() => {
                    setNotesDraft(lead.notes || '');
                    setEditingNotes(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-gst-figure hover:underline cursor-pointer"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              )}
            </div>
            {editingNotes ? (
              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs text-gst-ink focus:outline-none focus:border-gst-primary"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingNotes(false)}
                    className="px-2.5 py-1 rounded-md border border-gst-border bg-gst-surface text-[11px] text-gst-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateLeadNotes(lead.id, notesDraft.trim());
                      setEditingNotes(false);
                    }}
                    className="px-3 py-1 rounded-md bg-gst-primary text-gst-on-primary text-[11px] font-medium cursor-pointer"
                  >
                    Save Notes
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-gst-muted leading-relaxed">
                {lead.notes || 'No notes recorded yet.'}
              </p>
            )}
          </div>
        </Card>

        {/* Follow-up History & Sales Activity */}
        <Card className="lg:col-span-7 p-5 space-y-5">
          <h2 className="text-base font-semibold text-gst-forest">
            Follow-up History &amp; Activity
          </h2>

          {can('leads', 'edit') && (
            <form
              onSubmit={handleAddFollowUp}
              className="rounded-xl bg-gst-canvas border border-gst-border p-3.5 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={followUpChannel}
                  onChange={(e) =>
                    setFollowUpChannel(
                      e.target.value as 'Phone' | 'Site Visit' | 'WhatsApp' | 'Office Meeting'
                    )
                  }
                  className="rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs"
                >
                  <option value="Phone">Phone Call</option>
                  <option value="Site Visit">Site Visit</option>
                  <option value="WhatsApp">WhatsApp Update</option>
                  <option value="Office Meeting">Office Meeting</option>
                </select>
                <input
                  type="date"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={followUpSummary}
                  onChange={(e) => setFollowUpSummary(e.target.value)}
                  placeholder="Log follow-up outcome..."
                  className="flex-1 rounded-lg border border-gst-border bg-gst-surface px-3 py-2 text-xs focus:outline-none focus:border-gst-primary"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-xs font-medium cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>Log</span>
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {lead.followUpHistory.length === 0 ? (
              <p className="text-xs text-gst-muted">No follow-up entries recorded yet.</p>
            ) : (
              lead.followUpHistory.map((fu) => {
                const isEditingThis = editingFuId === fu.id;
                return (
                  <div
                    key={fu.id}
                    className="rounded-xl border border-gst-border p-3 text-xs space-y-2"
                  >
                    {isEditingThis ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={editFuChannel}
                            onChange={(e) =>
                              setEditFuChannel(
                                e.target.value as
                                  | 'Phone'
                                  | 'Site Visit'
                                  | 'WhatsApp'
                                  | 'Office Meeting'
                              )
                            }
                            className="rounded-lg border border-gst-border bg-gst-surface px-2 py-1.5 text-xs"
                          >
                            <option value="Phone">Phone Call</option>
                            <option value="Site Visit">Site Visit</option>
                            <option value="WhatsApp">WhatsApp Update</option>
                            <option value="Office Meeting">Office Meeting</option>
                          </select>
                          <input
                            type="date"
                            value={editFuDate}
                            onChange={(e) => setEditFuDate(e.target.value)}
                            className="rounded-lg border border-gst-border bg-gst-surface px-2 py-1.5 text-xs"
                          />
                          <input
                            type="date"
                            value={editFuNextDate}
                            onChange={(e) => setEditFuNextDate(e.target.value)}
                            placeholder="Next follow-up"
                            className="rounded-lg border border-gst-border bg-gst-surface px-2 py-1.5 text-xs"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={editFuSummary}
                          onChange={(e) => setEditFuSummary(e.target.value)}
                          className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs focus:outline-none focus:border-gst-primary"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingFuId(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-gst-border bg-gst-surface text-[11px] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>Cancel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!editFuSummary.trim()) return;
                              updateFollowUp(lead.id, fu.id, {
                                summary: editFuSummary.trim(),
                                channel: editFuChannel,
                                date: editFuDate,
                                nextFollowUpDate: editFuNextDate || undefined,
                              });
                              setEditingFuId(null);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-gst-primary text-gst-on-primary text-[11px] font-medium cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-gst-forest">
                            {fu.byEmployeeName} &middot; {fu.channel}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-gst-muted">{formatDate(fu.date)}</span>
                            {can('leads', 'edit') && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  title="Edit follow-up"
                                  onClick={() => {
                                    setEditingFuId(fu.id);
                                    setEditFuChannel(fu.channel);
                                    setEditFuDate(fu.date);
                                    setEditFuNextDate(fu.nextFollowUpDate || '');
                                    setEditFuSummary(fu.summary);
                                  }}
                                  className="p-1 rounded hover:bg-gst-light text-gst-figure cursor-pointer"
                                >
                                  <Edit2 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  title="Delete follow-up"
                                  onClick={() => deleteFollowUp(lead.id, fu.id)}
                                  className="p-1 rounded hover:bg-[#C84D4D]/10 text-gst-error-text cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                        <p className="text-gst-ink">{fu.summary}</p>
                        {fu.nextFollowUpDate && (
                          <div className="text-[10px] text-gst-muted">
                            Next follow-up: {formatDate(fu.nextFollowUpDate)}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-3 border-t border-gst-border">
            <h3 className="text-xs font-semibold text-gst-forest mb-2">
              Recent Sales &amp; System Activity
            </h3>
            {salesActivity.length === 0 ? (
              <p className="text-xs text-gst-muted">
                Created on {formatDateTime(lead.createdAt)} &middot; Last updated {formatDateTime(lead.updatedAt)}.
              </p>
            ) : (
              <div className="space-y-1.5">
                {salesActivity.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-center justify-between text-xs py-1 border-b border-gst-border last:border-0"
                  >
                    <span className="text-gst-ink">
                      <strong>{act.employeeName}</strong>: {act.action}
                    </span>
                    <span className="text-gst-muted">
                      {formatDateTime(act.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Project & Payment Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gst-forest">
              Project Progress
            </h2>
            {linkedProject && (
              <Link
                href="/projects"
                className="px-2.5 py-1 rounded-md bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary"
              >
                Open in Projects ({linkedProject.overallProgress}%)
              </Link>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <StageMini label="Meter Name" status={lead.meterNameChangeStatus} />
            <StageMini label="Civil Work" status={lead.civilWorkStatus} />
            <StageMini label="Installation" status={lead.installationStatus} />
            <StageMini label="Net Meter" status={lead.netMeterStatus} />
            <StageMini label="Subsidy" status={lead.subsidyStatus} />
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gst-forest">
              Payment Information
            </h2>
            <Link
              href="/payments"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Manage Payments</span>
            </Link>
          </div>
          {paymentBreakdown ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg bg-gst-canvas p-2.5 border border-gst-border">
                <div className="text-gst-muted">Project Value</div>
                <div className="font-semibold text-gst-forest mt-0.5">
                  {formatINR(paymentBreakdown.projectValue)}
                </div>
              </div>
              <div className="rounded-lg bg-gst-light p-2.5 border border-gst-tint-border">
                <div className="text-gst-figure">Received</div>
                <div className="font-semibold text-gst-forest mt-0.5">
                  {formatINR(paymentBreakdown.totalReceived)}
                </div>
              </div>
              <div className="rounded-lg bg-gst-canvas p-2.5 border border-gst-border">
                <div className="text-gst-muted">Outstanding</div>
                <div className="font-semibold text-gst-error-text mt-0.5">
                  {formatINR(paymentBreakdown.totalOutstanding)}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-gst-muted">
              Payment tracking will be initialized once the lead converts to a Won order.
            </p>
          )}
        </Card>
      </div>

      <LeadFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        initialLead={lead}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={() => {
          deleteLead(lead.id);
          router.push('/leads');
        }}
        title="Delete Lead Record"
        message={`Are you sure you want to remove lead ${lead.customerName} (${lead.id})? Linked project and payment entries for this lead will also be removed.`}
        confirmLabel="Delete Lead"
        danger
      />
    </div>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-1 border-b border-gst-border last:border-0">
      <span className="inline-flex items-center gap-1.5 text-gst-muted">
        {icon}
        {label}
      </span>
      <span className="font-medium text-gst-ink text-right">{value}</span>
    </div>
  );
}

function StageMini({ label, status }: { label: string; status: Parameters<typeof getStageTone>[0] }) {
  return (
    <div className="rounded-lg border border-gst-border bg-gst-canvas p-2.5">
      <div className="text-[11px] text-gst-muted mb-1">{label}</div>
      <Badge tone={getStageTone(status)}>{status}</Badge>
    </div>
  );
}
