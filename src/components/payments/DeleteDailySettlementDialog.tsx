"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  TextField,
  Button,
  IconButton,
  Alert,
  CircularProgress,
  Chip,
  alpha,
  useTheme,
} from "@mui/material";
import {
  Close as CloseIcon,
  Delete as DeleteIcon,
  Warning as WarningIcon,
  CalendarMonth as CalendarIcon,
  Receipt as ReceiptIcon,
} from "@mui/icons-material";
import dayjs from "dayjs";
import { createClient } from "@/lib/supabase/client";
import { deleteSettlement } from "@/lib/services/settlementService";
import { broadcastWalletChange } from "@/hooks/queries/useEngineerWalletV2";
import type { SettlementDetails } from "./SettlementRefDetailDialog";

interface DeleteDailySettlementDialogProps {
  open: boolean;
  onClose: () => void;
  settlement: SettlementDetails | null;
  onSuccess?: () => void;
}

function formatCurrency(amount: number): string {
  return `Rs.${amount.toLocaleString()}`;
}

export default function DeleteDailySettlementDialog({
  open,
  onClose,
  settlement,
  onSuccess,
}: DeleteDailySettlementDialogProps) {
  const theme = useTheme();
  const supabase = createClient();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [reason, setReason] = useState("");

  const handleDelete = async () => {
    if (!settlement || confirmText !== "DELETE") return;

    setLoading(true);
    setError(null);

    try {
      // One path for every settlement delete: attendance, wallet spend, group and
      // payment rows are undone together.
      const result = await deleteSettlement(supabase, {
        settlementGroupId: settlement.settlementGroupId,
        reason: reason.trim() || "User requested deletion",
      });
      if (result.spendCancelled) broadcastWalletChange();

      onSuccess?.();
      onClose();
      setConfirmText("");
      setReason("");
    } catch (err: any) {
      console.error("Error deleting settlement:", err);
      setError(err.message || "Failed to delete settlement");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setConfirmText("");
    setReason("");
    setError(null);
    onClose();
  };

  if (!settlement) return null;

  const isConfirmValid = confirmText === "DELETE";

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: { borderRadius: 2 },
      }}
    >
      <DialogTitle
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          pb: 1,
          borderBottom: `1px solid ${theme.palette.divider}`,
          bgcolor: alpha(theme.palette.error.main, 0.04),
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <DeleteIcon color="error" />
          <Typography variant="h6" component="span" color="error.main">
            Delete Settlement
          </Typography>
        </Box>
        <IconButton aria-label="Close" onClick={handleClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ pt: 3 }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {/* Warning Alert */}
        <Alert severity="warning" icon={<WarningIcon />} sx={{ mb: 3 }}>
          <Typography variant="subtitle2" gutterBottom>
            This action cannot be undone!
          </Typography>
          <Typography variant="body2">
            Deleting this settlement will reverse all payment records, mark attendance as unpaid, and refund any engineer-wallet charge.
          </Typography>
        </Alert>

        {/* Settlement Details */}
        <Box sx={{ mb: 3, p: 2, bgcolor: alpha(theme.palette.grey[500], 0.05), borderRadius: 1 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
            <ReceiptIcon fontSize="small" color="primary" />
            <Chip
              label={settlement.settlementReference}
              color="primary"
              variant="outlined"
              sx={{ fontFamily: "monospace" }}
            />
          </Box>

          <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 1 }}>
            <CalendarIcon fontSize="small" color="action" />
            <Typography variant="body2">
              {dayjs(settlement.settlementDate).format("ddd, MMM DD, YYYY")}
            </Typography>
          </Box>

          {settlement.laborerCount > 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              {settlement.laborerCount} laborer{settlement.laborerCount > 1 ? "s" : ""}
            </Typography>
          )}

          <Typography variant="h5" fontWeight={600} color="error.main">
            {formatCurrency(settlement.totalAmount)}
          </Typography>
        </Box>

        {/* Reason for Deletion */}
        <TextField
          fullWidth
          size="small"
          label="Reason for Deletion (optional)"
          multiline
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why are you deleting this settlement?"
          sx={{ mb: 3 }}
        />

        {/* Confirmation Input */}
        <Box sx={{ p: 2, bgcolor: alpha(theme.palette.error.main, 0.04), borderRadius: 1 }}>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            Type <strong>DELETE</strong> to confirm:
          </Typography>
          <TextField
            fullWidth
            size="small"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value.toUpperCase())}
            placeholder="DELETE"
            error={confirmText.length > 0 && !isConfirmValid}
            sx={{
              "& .MuiOutlinedInput-root": {
                fontFamily: "monospace",
                fontSize: "1.1rem",
              },
            }}
          />
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, borderTop: `1px solid ${theme.palette.divider}` }}>
        <Button onClick={handleClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={handleDelete}
          disabled={loading || !isConfirmValid}
          startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <DeleteIcon />}
        >
          Delete Settlement
        </Button>
      </DialogActions>
    </Dialog>
  );
}
