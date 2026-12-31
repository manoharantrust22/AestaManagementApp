"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  FormControl,
  FormLabel,
  Select,
  MenuItem,
  InputLabel,
  Alert,
  CircularProgress,
  InputAdornment,
  Typography,
  Box,
} from "@mui/material";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { PossibleDuplicateNotice } from "@/components/common/PossibleDuplicateNotice";
import type {
  ContractPaymentType,
  PaymentChannel,
  PaymentMode,
} from "@/hooks/queries/useContractPayments";

interface RecordPaymentDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  siteId: string;
  contractId: string;
  contractTitle: string;
  /** Live signed balance (quoted - paid). Negative = over-paid. */
  remainingBalance: number;
  /**
   * When invoked from the Settle dispatcher (Slice D) we pre-pick the type
   * and amount so the engineer can confirm with one tap. Optional.
   */
  defaultPaymentType?: ContractPaymentType;
  defaultAmount?: number;
  /** Heading override — Settle flows want "Settle Asis for the week" etc. */
  titleOverride?: string;
  /**
   * When true, this contract is attendance-tracked under a workspace: money must be
   * recorded as a salary settlement, not a subcontract_payments lump. The form is
   * replaced by a redirect panel and submit is hard-guarded. Default false → all
   * existing (headcount / mid / client-payment) callers are unaffected.
   */
  gatedToWorkspace?: boolean;
  /** Optional handler to jump the user to Salary Settlements when gated. */
  onGoToSettlements?: () => void;
}

const PAYMENT_TYPES: Array<{
  value: ContractPaymentType;
  label: string;
  hint: string;
}> = [
  {
    value: "weekly_advance",
    label: "Daily / Weekly money",
    hint: "Cash given to the mesthri as he goes — typical daily expenses.",
  },
  {
    value: "part_payment",
    label: "Part payment",
    hint: "Lump payment for work done so far (interim instalment).",
  },
  {
    value: "milestone",
    label: "Milestone payment",
    hint: "Payment tied to a specific milestone being reached.",
  },
  {
    value: "final_settlement",
    label: "Final settlement",
    hint: "Closes the contract balance. Use when work is fully done.",
  },
];

function todayISO(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatINR(n: number): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n);
}

export function RecordPaymentDialog({
  open,
  onClose,
  onSaved,
  siteId,
  contractId,
  contractTitle,
  remainingBalance,
  defaultPaymentType,
  defaultAmount,
  titleOverride,
  gatedToWorkspace = false,
  onGoToSettlements,
}: RecordPaymentDialogProps) {
  const supabase = createClient();
  const queryClient = useQueryClient();

  const [paymentType, setPaymentType] = useState<ContractPaymentType>(
    defaultPaymentType ?? "weekly_advance"
  );
  const [amount, setAmount] = useState(
    defaultAmount && defaultAmount > 0 ? String(defaultAmount) : ""
  );
  const [paymentDate, setPaymentDate] = useState(todayISO());
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("cash");
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>("via_site_engineer");
  const [reference, setReference] = useState("");
  const [comments, setComments] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPaymentType(defaultPaymentType ?? "weekly_advance");
    setAmount(defaultAmount && defaultAmount > 0 ? String(defaultAmount) : "");
    setPaymentDate(todayISO());
    setPaymentMode("cash");
    setPaymentChannel("via_site_engineer");
    setReference("");
    setComments("");
    setError(null);
    setSubmitting(false);
  }, [open, defaultPaymentType, defaultAmount]);

  const presets = useMemo(() => {
    // Sensible amount chips when there's still balance to pay.
    // Over-paid contracts (balance <= 0) get no preset chips.
    const out: Array<{ label: string; value: number }> = [];
    if (remainingBalance > 0) {
      const round = (n: number) => Math.max(100, Math.round(n / 100) * 100);
      const half = round(remainingBalance / 2);
      out.push({ label: `½ balance ₹${formatINR(half)}`, value: half });
      out.push({ label: `Full balance ₹${formatINR(remainingBalance)}`, value: remainingBalance });
    }
    return out;
  }, [remainingBalance]);

  const balanceLine =
    remainingBalance > 0
      ? `Remaining balance ₹${formatINR(remainingBalance)}`
      : remainingBalance < 0
      ? `Over-paid by ₹${formatINR(-remainingBalance)} vs quote`
      : `On quote · no remaining balance`;

  const amountNum = Number(amount || "0");
  const canSubmit =
    !submitting && amount !== "" && !Number.isNaN(amountNum) && amountNum > 0 && !!paymentDate;

  const handleSubmit = async () => {
    // Defensive: attendance-tracked workspace contracts must never write a
    // subcontract_payments lump — money is recorded as a salary settlement.
    if (gatedToWorkspace) {
      setError("This contract is attendance-tracked — record money in Salary Settlements.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const sb = supabase as any;
      const insertRes = await sb
        .from("subcontract_payments")
        .insert({
          contract_id: contractId,
          amount: amountNum,
          payment_date: paymentDate,
          payment_type: paymentType,
          payment_mode: paymentMode,
          payment_channel: paymentChannel,
          reference_number: reference.trim() || null,
          comments: comments.trim() || null,
          is_deleted: false,
        })
        .select("id")
        .single();
      if (insertRes.error) throw insertRes.error;

      // Invalidate everything that depends on contract money
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["contract-payments", contractId] }),
        queryClient.invalidateQueries({
          queryKey: ["trade-reconciliations", "site", siteId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["trade-activity", "site", siteId],
        }),
        queryClient.invalidateQueries({ queryKey: ["trades", "site", siteId] }),
      ]);
      if (typeof BroadcastChannel !== "undefined") {
        const bc = new BroadcastChannel("subcontracts-changed");
        bc.postMessage({ siteId, contractId, kind: "payment", at: Date.now() });
        bc.close();
      }
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e.message ?? String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedTypeHint = PAYMENT_TYPES.find((t) => t.value === paymentType)?.hint;

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>
        {titleOverride ?? "Record payment"}
        <Typography variant="caption" color="text.secondary" component="div">
          {contractTitle} · {balanceLine}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        {gatedToWorkspace ? (
          <Stack spacing={2}>
            <Alert severity="info">
              This contract is attendance-tracked under a workspace. Record money as a{" "}
              <strong>salary settlement</strong> in Salary Settlements — the contract page shows
              money read-only.
            </Alert>
            {onGoToSettlements && (
              <Button variant="contained" onClick={onGoToSettlements}>
                Open Salary Settlements
              </Button>
            )}
          </Stack>
        ) : (
        <Stack spacing={2.5}>
          <FormControl>
            <FormLabel>What kind of payment?</FormLabel>
            <ToggleButtonGroup
              value={paymentType}
              exclusive
              onChange={(_, v) => v && setPaymentType(v)}
              size="small"
              sx={{ mt: 1, flexWrap: "wrap" }}
            >
              {PAYMENT_TYPES.map((t) => (
                <ToggleButton key={t.value} value={t.value} sx={{ textTransform: "none" }}>
                  {t.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            {selectedTypeHint && (
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.75 }}>
                {selectedTypeHint}
              </Typography>
            )}
          </FormControl>

          <Box>
            <TextField
              label="Amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              required
              fullWidth
              autoFocus
              InputProps={{
                startAdornment: <InputAdornment position="start">₹</InputAdornment>,
              }}
            />
            {presets.length > 0 && (
              <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: "wrap", gap: 1 }}>
                {presets.map((p) => (
                  <Button
                    key={p.label}
                    size="small"
                    variant="outlined"
                    onClick={() => setAmount(String(p.value))}
                  >
                    {p.label}
                  </Button>
                ))}
              </Stack>
            )}
          </Box>

          <TextField
            label="Payment date"
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            required
            fullWidth
            InputLabelProps={{ shrink: true }}
          />

          <PossibleDuplicateNotice
            siteId={siteId}
            amount={Number(amount) || 0}
            date={paymentDate}
            enabled={open}
          />

          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <FormControl fullWidth>
              <InputLabel id="pmode-label">Payment mode</InputLabel>
              <Select
                labelId="pmode-label"
                value={paymentMode}
                label="Payment mode"
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
              >
                <MenuItem value="cash">Cash</MenuItem>
                <MenuItem value="upi">UPI</MenuItem>
                <MenuItem value="bank_transfer">Bank transfer</MenuItem>
                <MenuItem value="cheque">Cheque</MenuItem>
                <MenuItem value="other">Other</MenuItem>
              </Select>
            </FormControl>

            <FormControl fullWidth>
              <InputLabel id="pchan-label">Paid via</InputLabel>
              <Select
                labelId="pchan-label"
                value={paymentChannel}
                label="Paid via"
                onChange={(e) => setPaymentChannel(e.target.value as PaymentChannel)}
              >
                <MenuItem value="via_site_engineer">Site engineer (cash on-site)</MenuItem>
                <MenuItem value="mesthri_at_office">Mesthri at office</MenuItem>
                <MenuItem value="company_direct_online">Company direct (bank/online)</MenuItem>
              </Select>
            </FormControl>
          </Stack>

          <TextField
            label="Reference / receipt number (optional)"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            fullWidth
          />

          <TextField
            label="Notes (optional)"
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            fullWidth
            multiline
            minRows={2}
          />

          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>
          {gatedToWorkspace ? "Close" : "Cancel"}
        </Button>
        {!gatedToWorkspace && (
          <Button
            variant="contained"
            onClick={handleSubmit}
            disabled={!canSubmit}
            startIcon={submitting ? <CircularProgress size={16} /> : null}
          >
            {submitting ? "Saving…" : "Record payment"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
