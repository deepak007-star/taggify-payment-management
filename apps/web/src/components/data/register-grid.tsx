"use client";

/**
 * The ONLY place that imports from @mui/*. Wraps MUI X Data Grid (Community) with server-side
 * pagination and sorting fed by our list endpoints. Excel export and row grouping are Premium
 * features and are deliberately not used (DESIGN.md §2.3).
 */
import { DataGrid, type GridColDef, type GridRowParams, type GridSortModel } from "@mui/x-data-grid";
import { useRouter } from "next/navigation";

export type { GridColDef };

export function RegisterGrid<T extends { id: string }>({
  rows,
  columns,
  loading,
  page,
  pageSize,
  total,
  sort,
  dir,
  onPageChange,
  onSortChange,
  rowHref,
  flat,
}: {
  rows: T[];
  columns: GridColDef<T>[];
  loading: boolean;
  page: number;
  pageSize: number;
  total: number;
  sort: string | undefined;
  dir: "asc" | "desc";
  onPageChange: (page: number, pageSize: number) => void;
  onSortChange: (sort: string | undefined, dir: "asc" | "desc") => void;
  rowHref: (row: T) => string;
  /** Inside a panel that already draws the card. */
  flat?: boolean;
}) {
  const router = useRouter();
  const sortModel: GridSortModel = sort ? [{ field: sort, sort: dir }] : [];

  return (
    <div className={flat ? "overflow-hidden" : "card overflow-hidden"}>
      <DataGrid
        rows={rows}
        columns={columns}
        loading={loading}
        rowCount={total}
        paginationMode="server"
        sortingMode="server"
        filterMode="server"
        disableColumnFilter
        disableColumnMenu
        disableRowSelectionOnClick
        paginationModel={{ page: page - 1, pageSize }}
        onPaginationModelChange={(m) => onPageChange(m.page + 1, m.pageSize)}
        pageSizeOptions={[25, 50, 100]}
        sortModel={sortModel}
        onSortModelChange={(m) => {
          const first = m[0];
          onSortChange(first?.field, first?.sort === "asc" ? "asc" : "desc");
        }}
        onRowClick={(params: GridRowParams<T>) => router.push(rowHref(params.row))}
        autoHeight
        rowHeight={64}
        columnHeaderHeight={48}
        sx={{
          border: 0,
          fontFamily: "var(--font-sans)",
          backgroundColor: "transparent",
          "--DataGrid-containerBackground": "transparent",
          "--DataGrid-rowBorderColor": "var(--divider)",
          "& .MuiDataGrid-row": { cursor: "pointer" },
          "& .MuiDataGrid-cell:focus, & .MuiDataGrid-columnHeader:focus, & .MuiDataGrid-cell:focus-within, & .MuiDataGrid-columnHeader:focus-within": { outline: "none" },
          "& .MuiDataGrid-columnHeaderTitle": { fontSize: 11, lineHeight: "16px", letterSpacing: "0.04em", fontWeight: 600, textTransform: "uppercase", color: "var(--muted-foreground)" },
          "& .MuiDataGrid-columnHeaders, & .MuiDataGrid-columnHeader": { backgroundColor: "color-mix(in oklab, var(--muted) 60%, transparent)" },
          "& .MuiDataGrid-cell": { fontSize: 13, borderColor: "var(--divider)" },
          "& .MuiDataGrid-row:hover": { backgroundColor: "var(--accent)" },
          "& .MuiDataGrid-footerContainer": { borderColor: "var(--divider)", minHeight: 52 },
          "& .mono": { fontFamily: "var(--font-mono)", fontVariantNumeric: "tabular-nums" },
        }}
      />
    </div>
  );
}
