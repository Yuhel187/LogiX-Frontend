export const MASTER_DATA_PERMISSIONS = {
  customerRead: "master-data:customer:read",
  customerManage: "master-data:customer:manage",
  productRead: "master-data:product:read",
  productManage: "master-data:product:manage",
  warehouseRead: "inventory:warehouse:read",
  warehouseCreate: "inventory:warehouse:create",
  warehouseUpdate: "inventory:warehouse:update",
  warehouseDelete: "inventory:warehouse:delete",
  vehicleRead: "transport:vehicle:read",
  vehicleManage: "transport:vehicle:manage",
} as const;

export const CUSTOMER_READ_ANY_PERMISSIONS = [
  MASTER_DATA_PERMISSIONS.customerRead,
  MASTER_DATA_PERMISSIONS.customerManage,
  "order:sales-order:read",
] as const;

export const PRODUCT_READ_ANY_PERMISSIONS = [
  MASTER_DATA_PERMISSIONS.productRead,
  MASTER_DATA_PERMISSIONS.productManage,
  "order:sales-order:read",
  "inventory:stock:read",
] as const;

export const WAREHOUSE_READ_ANY_PERMISSIONS = [
  MASTER_DATA_PERMISSIONS.warehouseRead,
  MASTER_DATA_PERMISSIONS.warehouseCreate,
  MASTER_DATA_PERMISSIONS.warehouseUpdate,
  "inventory:stock:read",
  "order:sales-order:read",
  "transport:trip:read",
  "forecast:read",
] as const;

export const VEHICLE_READ_ANY_PERMISSIONS = [
  MASTER_DATA_PERMISSIONS.vehicleRead,
  MASTER_DATA_PERMISSIONS.vehicleManage,
  "transport:trip:read",
] as const;
