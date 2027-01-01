"use client";

import { useState, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Box,
  Button,
  Grid,
  Paper,
  Typography,
  Chip,
  CircularProgress,
  Alert,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Tooltip,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Avatar,
  AvatarGroup,
} from "@mui/material";
import {
  Add as AddIcon,
  Inventory as InventoryIcon,
  Inventory2 as Inventory2Icon,
  Warning as WarningIcon,
  AccountBalance as BalanceIcon,
  Receipt as ReceiptIcon,
  Visibility as ViewIcon,
  CheckCircle as SettleIcon,
  Delete as DeleteIcon,
  CheckCircleOutline as CompletedIcon,
  Info as InfoIcon,
  Close as CloseIcon,
  Description as BillIcon,
  History as HistoryIcon,
  Edit as EditIcon,
} from "@mui/icons-material";
import ScreenshotViewer from "@/components/common/ScreenshotViewer";
import PageHeader from "@/components/layout/PageHeader";
import { useSite } from "@/contexts/SiteContext";
import {
  useRentalSummary,
  useOverdueRentals,
  useRentalOrders,
  useDeleteRentalOrder,
  useApproveRentalRequest,
} from "@/hooks/queries/useRentals";
import {
  OngoingRentalsList,
  RentalOrderDialog,
  HistoricalRentalDialog,
  RentalRequestForm,
  RentalOrderCard,
} from "@/components/rentals";
import { formatCurrency } from "@/lib/formatters";
import {
  RENTAL_ORDER_STATUS_LABELS,
  RENTAL_ORDER_STATUS_COLORS,
  type RentalOrderStatus,
} from "@/types/rental.types";
import dayjs from "dayjs";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  color?: "primary" | "success" | "warning" | "error";
  onClick?: () => void;
}

function StatCard({ title, value, subtitle, icon, color = "primary", onClick }: StatCardProps) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        cursor: onClick ? "pointer" : "default",
        transition: "box-shadow 0.2s",
        "&:hover": onClick ? { boxShadow: 2 } : {},
      }}
      onClick={onClick}
    >
      <Box display="flex" alignItems="flex-start" justifyContent="space-between">
        <Box>
          <Typography variant="caption" color="text.secondary">
            {title}
          </Typography>
          <Typography variant="h5" fontWeight={700} color={`${color}.main`}>
            {value}
          </Typography>
          {subtitle && (
            <Typography variant="caption" color="text.secondary">
              {subtitle}
            </Typography>
          )}
        </Box>
        <Box
          sx={{
            p: 1,
            borderRadius: 1,
            bgcolor: `${color}.50`,
            color: `${color}.main`,
          }}
        >
          {icon}
        </Box>
      </Box>
    </Paper>
  );
}

// Status badge colors
const getStatusColor = (status: RentalOrderStatus): "default" | "primary" | "secondary" | "error" | "info" | "success" | "warning" => {
  const colors: Record<RentalOrderStatus, "default" | "primary" | "secondary" | "error" | "info" | "success" | "warning"> = {
    pending: "secondary",
    approved: "info",
    draft: "default",
    confirmed: "info",
    active: "primary",
    partially_returned: "warning",
    completed: "success",
    cancelled: "error",
  };
  return colors[status] || "default";
};

export default function SiteRentalsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedSite } = useSite();
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [historicalDialogOpen, setHistoricalDialogOpen] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [requestFormOpen, setRequestFormOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<RentalOrderStatus | "all">("all");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [rentalToDelete, setRentalToDelete] = useState<{ id: string; orderNumber: string } | null>(null);
  const [itemPhotosDialog, setItemPhotosDialog] = useState<{
    open: boolean;
    items: Array<{ name: string; image_url: string | null; quantity: number }>;
    vendorName: string;
  }>({ open: false, items: [], vendorName: "" });
  const [imageViewer, setImageViewer] = useState<{
    open: boolean;
    images: string[];
    initialIndex: number;
    title: string;
  }>({ open: false, images: [], initialIndex: 0, title: "" });

  // Get tab from URL, default to "ongoing"
  const currentTab = searchParams.get("tab") || "ongoing";

  const siteId = selectedSite?.id || "";

  const { data: summary, isLoading: loadingSummary } = useRentalSummary(siteId);
  const { data: overdueRentals = [] } = useOverdueRentals(siteId);
  const deleteRentalOrder = useDeleteRentalOrder();
  const approveRequest = useApproveRentalRequest();

  const { data: pendingOrders = [] } = useRentalOrders(siteId, { status: "pending" } as any);

  // Fetch all rentals for the "all" and "history" tabs — not needed on "ongoing"
  const { data: allRentals = [], isLoading: loadingAllRentals } = useRentalOrders(
    siteId,
    currentTab === "history"
      ? { status: "completed" }
      : currentTab === "all"
        ? (statusFilter !== "all" ? { status: statusFilter } : undefined)
        : undefined,
    { enabled: currentTab !== "ongoing" }
  );

  // Filter rentals based on tab
  const displayedRentals = useMemo(() => {
    if (currentTab === "history") {
      return allRentals.filter(r => r.status === "completed" || r.status === "cancelled");
    }
    if (currentTab === "all") {
      if (statusFilter !== "all") {
        return allRentals.filter(r => r.status === statusFilter);
      }
      return allRentals;
    }
    return [];
  }, [allRentals, currentTab, statusFilter]);

  const handleViewOrder = (orderId: string) => {
    router.push(`/site/rentals/${orderId}`);
  };

  const handleCreateOrder = () => {
    setOrderDialogOpen(true);
  };

  const handleTabChange = (_: React.SyntheticEvent, newValue: string) => {
    router.push(`/site/rentals?tab=${newValue}`);
  };

  const handleDeleteClick = (id: string, orderNumber: string) => {
    setRentalToDelete({ id, orderNumber });
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (rentalToDelete) {
      await deleteRentalOrder.mutateAsync(rentalToDelete.id);
      setDeleteDialogOpen(false);
      setRentalToDelete(null);
    }
  };

  if (!selectedSite) {
    return (
      <Box p={4}>
        <Alert severity="info">Please select a site to view rentals.</Alert>
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Rental Management"
        subtitle={`Track equipment and scaffolding rentals at ${selectedSite.name}`}
        actions={
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={() => setRequestFormOpen(true)}
              size="small"
            >
              New Request
            </Button>
            <Button
              variant="outlined"
              startIcon={<HistoryIcon />}
              onClick={() => { setEditingOrderId(null); setHistoricalDialogOpen(true); }}
            >
              Historical Record
            </Button>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={handleCreateOrder}
            >
              New Rental
            </Button>
          </Box>
        }
      />

      {/* Dashboard Stats */}
      {loadingSummary ? (
        <Box display="flex" justifyContent="center" py={4}>
          <CircularProgress />
        </Box>
      ) : (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid size={{ xs: 6, sm: 6, md: 2.4 }}>
            <StatCard
              title="Ongoing Rentals"
              value={summary?.ongoingCount || 0}
              icon={<InventoryIcon />}
              color="primary"
            />
          </Grid>
          <Grid size={{ xs: 6, sm: 6, md: 2.4 }}>
            <StatCard
              title="Overdue"
              value={summary?.overdueCount || 0}
              subtitle={overdueRentals.length > 0 ? "Need attention" : undefined}
              icon={<WarningIcon />}
              color={summary?.overdueCount ? "error" : "success"}
            />
          </Grid>
          <Grid size={{ xs: 6, sm: 6, md: 2.4 }}>
            <StatCard
              title="Accrued Cost"
              value={formatCurrency(summary?.totalAccruedCost || 0)}
              subtitle="Running total"
              icon={<ReceiptIcon />}
              color="warning"
            />
          </Grid>
          <Grid size={{ xs: 6, sm: 6, md: 2.4 }}>
            <StatCard
              title="Balance Due"
              value={formatCurrency(summary?.totalDue || 0)}
              subtitle={`Advances: ${formatCurrency(summary?.totalAdvancesPaid || 0)}`}
              icon={<BalanceIcon />}
              color={summary?.totalDue && summary.totalDue > 0 ? "error" : "success"}
            />
          </Grid>
          <Grid size={{ xs: 6, sm: 6, md: 2.4 }}>
            <StatCard
              title="Completed"
              value={summary?.completedCount || 0}
              subtitle={`Settled: ${formatCurrency(summary?.totalSettledAmount || 0)}`}
              icon={<CompletedIcon />}
              color="success"
            />
          </Grid>
        </Grid>
      )}

      {/* Overdue Alert */}
      {overdueRentals.length > 0 && currentTab === "ongoing" && (
        <Alert
          severity="error"
          icon={<WarningIcon />}
          sx={{ mb: 2 }}
          action={
            <Chip
              size="small"
              label={`${overdueRentals.length} overdue`}
              color="error"
            />
          }
        >
          <Typography variant="body2" fontWeight={600}>
            Overdue Rentals Require Attention
          </Typography>
          <Typography variant="caption">
            {overdueRentals
              .slice(0, 3)
              .map((r) => r.vendor?.shop_name || r.vendor?.name)
              .join(", ")}
            {overdueRentals.length > 3 && ` +${overdueRentals.length - 3} more`}
          </Typography>
        </Alert>
      )}

      {/* Tabs */}
      <Paper variant="outlined" sx={{ mb: 2 }}>
        <Tabs
          value={currentTab}
          onChange={handleTabChange}
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab label="Ongoing" value="ongoing" />
          <Tab label="All Rentals" value="all" />
          <Tab label="History" value="history" />
        </Tabs>
      </Paper>

      {/* Tab Content */}
      {currentTab === "ongoing" && (
        <>
          {pendingOrders.length > 0 && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="subtitle2" color="warning.main" gutterBottom>
                {pendingOrders.length} request{pendingOrders.length > 1 ? "s" : ""} awaiting PO
              </Typography>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                {pendingOrders.map((order) => (
                  <Box key={order.id} sx={{ position: "relative" }}>
                    <RentalOrderCard order={order} onClick={() => handleViewOrder(order.id)} />
                    <Button
                      size="small"
                      variant="contained"
                      color="warning"
                      sx={{ position: "absolute", top: 8, right: 8 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        approveRequest.mutate(order.id);
                      }}
                      disabled={approveRequest.isPending}
                    >
                      Approve
                    </Button>
                  </Box>
                ))}
              </Box>
            </Box>
          )}
          <OngoingRentalsList
            siteId={siteId}
            onViewOrder={handleViewOrder}
            onCreateOrder={handleCreateOrder}
            showOverdueAlert={false}
            overdueRentals={overdueRentals}
          />
        </>
      )}

      {(currentTab === "all" || currentTab === "history") && (
        <Paper variant="outlined">
          {/* Filter for All tab */}
          {currentTab === "all" && (
            <Box p={2} display="flex" gap={2} alignItems="center" borderBottom="1px solid" borderColor="divider">
              <FormControl size="small" sx={{ minWidth: 150 }}>
                <InputLabel id="rentals-status-label">Status</InputLabel>
                <Select
                  labelId="rentals-status-label"
                  value={statusFilter}
                  label="Status"
                  onChange={(e) => setStatusFilter(e.target.value as RentalOrderStatus | "all")}
                >
                  <MenuItem value="all">All Status</MenuItem>
                  <MenuItem value="pending">Pending Request</MenuItem>
                  <MenuItem value="approved">Approved</MenuItem>
                  <MenuItem value="draft">Draft</MenuItem>
                  <MenuItem value="confirmed">Confirmed</MenuItem>
                  <MenuItem value="active">Active</MenuItem>
                  <MenuItem value="partially_returned">Partially Returned</MenuItem>
                  <MenuItem value="completed">Completed</MenuItem>
                  <MenuItem value="cancelled">Cancelled</MenuItem>
                </Select>
              </FormControl>
              <Typography variant="body2" color="text.secondary">
                {displayedRentals.length} rental{displayedRentals.length !== 1 ? "s" : ""}
              </Typography>
            </Box>
          )}

          {loadingAllRentals ? (
            <Box display="flex" justifyContent="center" py={4}>
              <CircularProgress />
            </Box>
          ) : displayedRentals.length === 0 ? (
            <Box p={4} textAlign="center">
              <Typography color="text.secondary">
                {currentTab === "history"
                  ? "No completed rentals yet"
                  : "No rentals found"}
              </Typography>
            </Box>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Order #</TableCell>
                    <TableCell>Vendor & Items</TableCell>
                    <TableCell>Start Date</TableCell>
                    <TableCell>End Date</TableCell>
                    <TableCell>Duration</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Vendor</TableCell>
                    <TableCell align="right">Inbound</TableCell>
                    <TableCell align="right">Outbound</TableCell>
                    <TableCell align="right">Paid</TableCell>
                    <TableCell align="right">Balance</TableCell>
                    <TableCell align="center">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {displayedRentals.map((rental) => {
                    // Get item details
                    const items = rental.items || [];

                    // Calculate duration — for completed orders respect exclude_start_date
                    const endDateForCalc = rental.actual_return_date || rental.expected_return_date || rental.start_date;
                    const durationDays = Math.max(
                      1,
                      dayjs(endDateForCalc).diff(dayjs(rental.start_date), "day") +
                        (rental.exclude_start_date ? 0 : 1)
                    );

                    // Check if any item is hourly
                    const hasHourlyItems = items.some(item => item.rate_type === "hourly");

                    const inboundTotal = (rental.transport_cost_outward || 0) +
                      (rental.loading_cost_outward || 0) +
                      (rental.unloading_cost_outward || 0);
                    const outboundTotal = (rental.transport_cost_return || 0);
                    const transportTotal = inboundTotal + outboundTotal;

                    // For completed orders use the stored actual_total (reflects user-entered or edited total).
                    // For active orders recalculate dynamically from items × days.
                    const itemsTotal = (rental.status === "completed" && rental.actual_total != null)
                      ? rental.actual_total
                      : items.reduce((sum, item) => {
                          const rateType = item.rate_type || "daily";
                          if (rateType === "hourly") {
                            return sum + (item.quantity || 0) * (item.daily_rate_actual || 0) * (item.hours_used || 0);
                          } else {
                            return sum + (item.quantity || 0) * (item.daily_rate_actual || 0) * durationDays;
                          }
                        }, 0);
                    const estimatedTotal = itemsTotal + transportTotal;

                    // Check for settlement data
                    const rentalSettlements = rental.settlements ?? [];
                    const settlement = rentalSettlements.find((s: any) => s.party_type === "vendor") ?? rentalSettlements[0];
                    const settledPartySet = new Set(rentalSettlements.map((s: any) => s.party_type as string));
                    // Vendor-handled transport (outward_by/return_by IN ('vendor', NULL)) is bundled
                    // into the vendor settlement and does not require its own settle action.
                    const outwardIsVendor = rental.outward_by == null || rental.outward_by === "vendor";
                    const returnIsVendor = rental.return_by == null || rental.return_by === "vendor";
                    const inboundNeedSettlement = (rental.transport_cost_outward ?? 0) > 0 && !outwardIsVendor && !settledPartySet.has("transport_inbound") && !settledPartySet.has("transport");
                    const outboundNeedSettlement = (rental.transport_cost_return ?? 0) > 0 && !returnIsVendor && !settledPartySet.has("transport_outbound") && !settledPartySet.has("transport");
                    const vendorSettled = settledPartySet.has("vendor");
                    const isFullySettled = vendorSettled && !inboundNeedSettlement && !outboundNeedSettlement;
                    const isSettled = rental.status === "completed" && isFullySettled;
                    const transportPending = (inboundNeedSettlement ? (rental.transport_cost_outward || 0) : 0)
                      + (outboundNeedSettlement ? (rental.transport_cost_return || 0) : 0);

                    // Total money actually paid = all advances + sum of all settlement final amounts
                    const totalSettlementPaid = rentalSettlements.reduce((sum: number, s: any) =>
                      sum + (s.negotiated_final_amount ?? 0), 0);
                    const totalPaid = (rental.total_advance_paid || 0) + totalSettlementPaid;
                    const finalTotal = estimatedTotal; // always show gross

                    // Discount: if vendor settled and totalPaid < gross (bargained)
                    const wasNegotiated = vendorSettled && totalPaid < estimatedTotal - 0.5;

                    // Balance: remaining amount still owed
                    let balance: number;
                    if (isFullySettled) {
                      balance = 0;
                    } else if (vendorSettled) {
                      // Only transport remains
                      balance = transportPending;
                    } else {
                      balance = estimatedTotal - totalPaid;
                    }

                    // Get item summary
                    const itemSummary = items.map(item => {
                      const rateType = item.rate_type || "daily";
                      const rateLabel = rateType === "hourly"
                        ? `${item.hours_used || 0}hrs @ ₹${item.daily_rate_actual}/hr`
                        : `₹${item.daily_rate_actual}/day`;
                      return `${item.rental_item?.name || "Item"} (${item.quantity}x ${rateLabel})`;
                    }).join(", ");

                    return (
                      <TableRow
                        key={rental.id}
                        hover
                        sx={{ cursor: "pointer" }}
                        onClick={() => handleViewOrder(rental.id)}
                      >
                        <TableCell>
                          <Typography variant="body2" fontWeight={500}>
                            {rental.rental_order_number}
                          </Typography>
                          {isSettled && (settlement as any)?.settlement_reference && (
                            <Typography variant="caption" color="text.secondary" display="block">
                              Ref: {(settlement as any).settlement_reference}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                            <AvatarGroup
                              max={3}
                              sx={{
                                cursor: "pointer",
                                "& .MuiAvatar-root": {
                                  width: 32,
                                  height: 32,
                                  fontSize: 12,
                                  border: "2px solid",
                                  borderColor: "background.paper",
                                },
                                "&:hover .MuiAvatar-root": {
                                  opacity: 0.8,
                                },
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                const itemsWithPhotos = items.map(item => ({
                                  name: item.rental_item?.name || "Item",
                                  image_url: item.rental_item?.image_url || null,
                                  quantity: item.quantity || 1,
                                }));
                                setItemPhotosDialog({
                                  open: true,
                                  items: itemsWithPhotos,
                                  vendorName: rental.vendor?.shop_name || rental.vendor?.name || "Vendor",
                                });
                              }}
                            >
                              {items.map((item, idx) => (
                                <Avatar
                                  key={idx}
                                  src={item.rental_item?.image_url || undefined}
                                  variant="rounded"
                                  sx={{ bgcolor: "action.hover" }}
                                >
                                  <Inventory2Icon sx={{ fontSize: 16, color: "text.disabled" }} />
                                </Avatar>
                              ))}
                            </AvatarGroup>
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" fontWeight={500}>
                                {rental.vendor?.shop_name || rental.vendor?.name || "-"}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" sx={{ display: "block", maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {items.length} item{items.length !== 1 ? "s" : ""}
                              </Typography>
                            </Box>
                          </Box>
                        </TableCell>
                        <TableCell>
                          {dayjs(rental.start_date).format("DD MMM YY")}
                        </TableCell>
                        <TableCell>
                          {rental.actual_return_date ? (
                            <Typography variant="body2" color="success.main">
                              {dayjs(rental.actual_return_date).format("DD MMM YY")}
                            </Typography>
                          ) : rental.expected_return_date ? (
                            dayjs(rental.expected_return_date).format("DD MMM YY")
                          ) : (
                            "-"
                          )}
                        </TableCell>
                        <TableCell>
                          {hasHourlyItems ? (
                            <Typography variant="body2">
                              {items.filter(i => i.rate_type === "hourly").reduce((sum, i) => sum + (i.hours_used || 0), 0)} hrs
                            </Typography>
                          ) : (
                            <Typography variant="body2">
                              {durationDays} day{durationDays !== 1 ? "s" : ""}
                            </Typography>
                          )}
                          {rental.actual_return_date && (
                            <Chip size="small" label="Returned" color="success" sx={{ ml: 0.5 }} />
                          )}
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={RENTAL_ORDER_STATUS_LABELS[rental.status]}
                            color={getStatusColor(rental.status)}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 0.25 }}>
                            <Typography variant="body2">{formatCurrency(itemsTotal)}</Typography>
                            {wasNegotiated && (
                              <Chip
                                size="small"
                                label={`-${formatCurrency(estimatedTotal - totalPaid)}`}
                                color="success"
                                variant="outlined"
                                sx={{ height: 16, fontSize: "0.6rem" }}
                              />
                            )}
                          </Box>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" color={inboundTotal > 0 ? undefined : "text.disabled"}>
                            {formatCurrency(inboundTotal)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" color={outboundTotal > 0 ? undefined : "text.disabled"}>
                            {formatCurrency(outboundTotal)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography color={isSettled ? "success.main" : undefined}>
                            {formatCurrency(totalPaid)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          {isSettled ? (
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 0.5 }}>
                              <Chip size="small" label="Settled" color="success" variant="outlined" />
                              {(settlement as any)?.vendor_bill_url && (
                                <Tooltip title="View Vendor Bill">
                                  <IconButton
                                    size="small"
                                    onClick={(e) => { e.stopPropagation(); window.open((settlement as any).vendor_bill_url, "_blank"); }}
                                  >
                                    <BillIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {((settlement as any)?.final_receipt_url || (settlement as any)?.upi_screenshot_url) && (
                                <Tooltip title="View Payment Receipt">
                                  <IconButton
                                    size="small"
                                    color="info"
                                    onClick={(e) => { e.stopPropagation(); window.open((settlement as any).final_receipt_url || (settlement as any).upi_screenshot_url, "_blank"); }}
                                  >
                                    <ReceiptIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </Box>
                          ) : vendorSettled && transportPending > 0 ? (
                            <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 0.5 }}>
                              <Typography color="warning.main" fontWeight={500} variant="body2">
                                {formatCurrency(transportPending)}
                              </Typography>
                              <Chip
                                size="small"
                                icon={<WarningIcon sx={{ fontSize: "12px !important" }} />}
                                label="Transport"
                                color="warning"
                                variant="outlined"
                                sx={{ height: 18, fontSize: "0.65rem" }}
                              />
                            </Box>
                          ) : (
                            <Typography
                              color={balance > 0 ? "error.main" : "success.main"}
                              fontWeight={500}
                            >
                              {formatCurrency(balance)}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="center" onClick={(e) => e.stopPropagation()}>
                          <Tooltip title="View Details">
                            <IconButton
                              size="small"
                              onClick={() => handleViewOrder(rental.id)}
                            >
                              <ViewIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {(rental.status === "completed" || rental.status === "draft") && (
                            <Tooltip title={rental.status === "draft" ? "Continue Editing Draft" : "Edit Record"}>
                              <IconButton
                                size="small"
                                onClick={() => {
                                  setEditingOrderId(rental.id);
                                  setHistoricalDialogOpen(true);
                                }}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {rental.status !== "cancelled" && !isSettled && (
                            <Tooltip title={rental.status === "completed" ? "Settle remaining" : "Settle"}>
                              <IconButton
                                size="small"
                                color="success"
                                onClick={() => handleViewOrder(rental.id)}
                              >
                                <SettleIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Tooltip title="Delete">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => handleDeleteClick(rental.id, rental.rental_order_number)}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>
      )}

      {/* Create Order Dialog */}
      <RentalOrderDialog
        open={orderDialogOpen}
        onClose={() => setOrderDialogOpen(false)}
        siteId={siteId}
      />

      {/* Historical Rental Record Dialog (create + edit) */}
      <HistoricalRentalDialog
        open={historicalDialogOpen}
        onClose={() => { setHistoricalDialogOpen(false); setEditingOrderId(null); }}
        siteId={siteId}
        orderId={editingOrderId}
      />

      {/* New Rental Request Form */}
      <RentalRequestForm
        open={requestFormOpen}
        onClose={() => setRequestFormOpen(false)}
        siteId={siteId}
        onSuccess={() => setRequestFormOpen(false)}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
      >
        <DialogTitle>Delete Rental Order</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete rental order{" "}
            <strong>{rentalToDelete?.orderNumber}</strong>? This will also delete
            all associated advances, returns, and items. This action cannot be
            undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleDeleteConfirm}
            color="error"
            variant="contained"
            disabled={deleteRentalOrder.isPending}
          >
            {deleteRentalOrder.isPending ? "Deleting..." : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Item Photos Dialog */}
      <Dialog
        open={itemPhotosDialog.open}
        onClose={() => setItemPhotosDialog({ open: false, items: [], vendorName: "" })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Box>
            <Typography variant="h6" component="span">Rental Items</Typography>
            <Typography variant="caption" color="text.secondary">
              {itemPhotosDialog.vendorName}
            </Typography>
          </Box>
          <IconButton aria-label="Close"
            onClick={() => setItemPhotosDialog({ open: false, items: [], vendorName: "" })}
            size="small"
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {itemPhotosDialog.items.map((item, idx) => (
              <Box
                key={idx}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 2,
                  p: 1.5,
                  borderRadius: 1,
                  bgcolor: "action.hover",
                }}
              >
                <Avatar
                  src={item.image_url || undefined}
                  variant="rounded"
                  sx={{
                    width: 56,
                    height: 56,
                    cursor: item.image_url ? "pointer" : "default",
                    "&:hover": item.image_url ? { opacity: 0.8, boxShadow: 2 } : {},
                  }}
                  onClick={() => {
                    if (item.image_url) {
                      const allImages = itemPhotosDialog.items
                        .filter(i => i.image_url)
                        .map(i => i.image_url!);
                      const currentIndex = allImages.indexOf(item.image_url);
                      setImageViewer({
                        open: true,
                        images: allImages,
                        initialIndex: currentIndex >= 0 ? currentIndex : 0,
                        title: item.name,
                      });
                    }
                  }}
                >
                  <Inventory2Icon sx={{ color: "text.disabled" }} />
                </Avatar>
                <Box sx={{ flex: 1 }}>
                  <Typography variant="body2" fontWeight={500}>
                    {item.name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Quantity: {item.quantity}
                  </Typography>
                </Box>
                {item.image_url && (
                  <Chip
                    size="small"
                    label="View"
                    variant="outlined"
                    onClick={() => {
                      const allImages = itemPhotosDialog.items
                        .filter(i => i.image_url)
                        .map(i => i.image_url!);
                      const currentIndex = allImages.indexOf(item.image_url!);
                      setImageViewer({
                        open: true,
                        images: allImages,
                        initialIndex: currentIndex >= 0 ? currentIndex : 0,
                        title: item.name,
                      });
                    }}
                    sx={{ cursor: "pointer" }}
                  />
                )}
              </Box>
            ))}
            {itemPhotosDialog.items.length === 0 && (
              <Typography color="text.secondary" textAlign="center" py={2}>
                No items in this order
              </Typography>
            )}
          </Box>
        </DialogContent>
      </Dialog>

      {/* Image Viewer */}
      <ScreenshotViewer
        open={imageViewer.open}
        onClose={() => setImageViewer({ open: false, images: [], initialIndex: 0, title: "" })}
        images={imageViewer.images}
        initialIndex={imageViewer.initialIndex}
        title={imageViewer.title}
      />
    </Box>
  );
}
