# LogiX Frontend

[English](README.md) | Tiếng Việt

**LogiX Frontend** là tầng giao diện người dùng (Experience Layer) được xây dựng bằng Next.js App Router cho nền tảng quản lý vận hành logistics và phân phối B2B đa tenant **LogiX**. Các microservice ở tầng backend ([LogiX-Backend](https://github.com/khailearntodev/LogiX-Backend)), được truy cập thông qua API Gateway, chịu trách nhiệm toàn bộ về quy tắc nghiệp vụ, lưu trữ dữ liệu, cô lập đa tenant, kiểm tra phân quyền RBAC và chuyển đổi trạng thái. Repository này đảm nhiệm trải nghiệm web, tiêu thụ các API contract được phê duyệt và lớp điều phối BFF cho AG-UI / CopilotKit.



## Mục lục

- [1. Các phân hệ chức năng](#1-các-phân-hệ-chức-năng)
- [2. Công nghệ sử dụng](#2-công-nghệ-sử-dụng)
- [3. Kiến trúc & ranh giới phân tầng](#3-kiến-trúc--ranh-giới-phân-tầng)
- [4. Yêu cầu môi trường](#4-yêu-cầu-môi-trường)
- [5. Hướng dẫn cài đặt và khởi chạy](#5-hướng-dẫn-cài-đặt-và-khởi-chạy)
- [6. Tập lệnh & kiểm thử](#6-tập-lệnh--kiểm-thử)
- [7. Tài liệu nội bộ](#7-tài-liệu-nội-bộ)
- [8. Repository liên quan](#8-repository-liên-quan)

---

## 1. Các phân hệ chức năng

Trang giới thiệu công khai tại `/` (`src/app/(public)`) cung cấp thông tin tổng quan sản phẩm và biểu mẫu đăng ký trải nghiệm (demo). Toàn bộ nghiệp vụ vận hành và quản trị sau khi xác thực được tổ chức thành 15 module tính năng trong `src/features/`:

| Phân hệ | Đường dẫn chính | Phạm vi chức năng |
|---|---|---|
| `dashboard` | `/dashboard` | Tổng quan vận hành, chỉ số KPI và điểm truy cập nhanh các luồng nghiệp vụ |
| `identity` | `/login`, `/register`, `/invite`, `/forgot-password`, `/reset-password`, `/settings/account`, `/settings/organization`, `/organization/[orgId]` | Xác thực, mời thành viên, chuyển đổi tenant, quản trị vai trò & ma trận phân quyền RBAC, và cấu hình chỉ dẫn AI theo tổ chức |
| `admin` | `/admin/organizations`, `/admin/users`, `/admin/contacts` | Quản trị cấp nền tảng cho tổ chức, tài khoản người dùng và yêu cầu liên hệ/demo |
| `master-data` | `/master-data/customers`, `/master-data/products`, `/master-data/warehouses`, `/master-data/vehicles`, `/master-data/drivers` | Quản lý dữ liệu nền gồm khách hàng, sản phẩm/SKU, kho bãi, đội xe và tài xế (bao gồm định vị địa lý tại Việt Nam và liên kết lại tài khoản tài xế) |
| `orders` | `/orders`, `/orders/new`, `/orders/[orderId]`, `/orders/[orderId]/edit` | Tạo mới, chỉnh sửa và theo dõi vòng đời đơn hàng bán |
| `inventory` | `/inventory` | Theo dõi số dư tồn kho theo kho, giữ chỗ (reservation) và lịch sử biến động tồn |
| `shipments` | `/shipments`, `/shipments/[shipmentId]` | Hoàn tất đơn hàng (fulfillment), quy trình soạn/đóng gói và theo dõi lô giao hàng |
| `transport` | `/transport`, `/transport/new`, `/transport/[tripId]`, `/driver/trips`, `/driver/trips/[tripId]` | Lập kế hoạch chuyến giao, điều phối, sắp xếp thứ tự điểm dừng, xem trước/xác nhận hủy chuyến và giao diện thực thi chuyến giao tối ưu cho tài xế |
| `routes` | `/routes` | Trực quan hóa bản đồ và tối ưu hóa tuyến đường giao hàng với Leaflet (kết nối dịch vụ VRP/OSRM phía backend) |
| `forecast` | `/forecast` | Chạy dự báo nhu cầu, biểu đồ chuỗi thời gian (Recharts) và phân tích rủi ro thiếu hàng |
| `chat` | `/conversations` & thanh bên Copilot toàn cục | Trợ lý AI Planner trên giao thức CopilotKit + AG-UI, hỗ trợ thẻ phê duyệt thao tác nhạy cảm (`useInterrupt`), quản lý luồng hội thoại và lưu trạng thái cục bộ bằng SQLite |
| `schedules` | `/schedules` | Quản lý các tác vụ AI chạy định kỳ và theo lịch biểu |
| `ai-config` | Tích hợp trong trang cài đặt tổ chức & AI | Cấu hình mô hình AI và tham số vận hành theo từng tenant |
| `notifications` | `/notifications`, `/broadcasts` | Thông báo sự kiện thời gian thực qua Socket.IO và thông báo phát sóng toàn tổ chức |
| `audit` | `/audit-logs` | Tra cứu nhật ký kiểm toán bất biến và lọc lịch sử thao tác trên hệ thống |

---

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| **Framework & Ngôn ngữ** | Next.js 16.3 (App Router), React 19.2, TypeScript 5 |
| **Giao diện & Thành phần UI** | Tailwind CSS v4 (`src/app/globals.css`), shadcn/ui (`radix-ui`, `@base-ui/react`, `lucide-react`, `sonner`, `cmdk`, `vaul`) |
| **Trực quan hóa & Bản đồ** | Recharts 3.8, Leaflet 1.9 |
| **AI Copilot & Agent Runtime** | CopilotKit 1.77 (`@copilotkit/react-core`, `@copilotkit/runtime`, `@copilotkit/sqlite-runner`, `better-sqlite3`), AG-UI Client (`@ag-ui/client`) |
| **Thời gian thực & Kiểm tra dữ liệu** | Socket.IO Client 4.8, Zod 4.6, `date-fns` 4.4 |
| **Đa ngôn ngữ & Giao diện** | Từ điển JSON (`src/locales/en.json`, `src/locales/vi.json`), `next-themes` (Sáng/Tối), font `Inter` (`latin`, `vietnamese`) |
| **Quản lý gói, Kiểm thử & CI** | pnpm 11.9.0, Vitest 5.0, ESLint 9 (`eslint-config-next`), GitHub Actions |

---

## 3. Kiến trúc & ranh giới phân tầng

### Tích hợp hệ thống

```mermaid
flowchart LR
    Browser["Trình duyệt người dùng"] --> AppRouter["Next.js App Router (src/app)"]
    AppRouter --> Features["Phân hệ nghiệp vụ & UI (src/features, src/components)"]
    Features --> Transport["Giao tiếp HTTP & WS (src/lib/api, Socket.IO)"]
    Features --> BFF["Route Handlers BFF (/api/copilotkit, /api/agent/threads)"]
    BFF --> Sqlite["SQLite Runner cục bộ (.data/threads.db)"]
    Transport --> Gateway["API Gateway LogiX-Backend (REST & Socket.IO)"]
    BFF --> GatewayAgent["API Gateway LogiX-Backend (/api/v1/agent)"]
```

### Cấu trúc thư mục

```text
LogiX-Frontend/
├── .github/workflows/ci.yml    # Pipeline CI kiểm tra lint, typecheck và production build
├── docs/                       # Tài liệu kiến trúc, API contract, ADR và quy trình làm việc
├── public/                     # Tài nguyên thương hiệu chính thức (logo_logix.png, fav_logo_logix.png)
├── src/
│   ├── app/
│   │   ├── (public)/           # Trang giới thiệu công khai và luồng đăng ký demo
│   │   ├── (auth)/             # Đăng nhập, đăng ký, xác nhận lời mời, khôi phục mật khẩu
│   │   ├── (workspace)/        # Các trang vận hành, quản trị và giao diện tài xế đã xác thực
│   │   ├── api/                # BFF route handlers (CopilotKit runtime & agent threads)
│   │   └── globals.css         # Cấu hình Tailwind CSS v4 và design tokens
│   ├── components/
│   │   ├── ui/                 # Các thành phần shadcn/ui thuần giao diện, độc lập nghiệp vụ
│   │   └── shared/             # Các thành phần UI tổng hợp dùng chung, không gắn nghiệp vụ
│   ├── features/               # 15 phân hệ nghiệp vụ độc lập
│   ├── lib/
│   │   ├── api/                # HTTP transport client, ánh xạ lỗi và contract dùng chung
│   │   ├── auth/               # Bộ điều hợp phiên làm việc và token
│   │   ├── config/             # Cấu hình biến môi trường và định tuyến đã kiểm tra kiểu
│   │   ├── format/             # Tiện ích định dạng dữ liệu hiển thị
│   │   ├── i18n/               # Provider và tiện ích đa ngôn ngữ
│   │   ├── markdown/           # Bộ phân tích nội dung Markdown
│   │   ├── agui-server.ts      # Tiện ích server-only chuyển tiếp yêu cầu AG-UI
│   │   └── sqlite-runner.ts    # Tiện ích server-only lưu trữ luồng hội thoại CopilotKit bằng SQLite
│   └── locales/                # Bộ từ điển đa ngôn ngữ EN/VI
├── next.config.ts              # Cấu hình Next.js (đã tắt telemetry)
├── vitest.config.mts           # Cấu hình kiểm thử đơn vị với Vitest
└── package.json                # Khai báo script và thư viện phụ thuộc
```

### Ma trận phụ thuộc giữa các tầng

| Tầng nguồn | Được phép import | Không được phép import |
|---|---|---|
| `src/app` | `features`, `components/shared`, `components/ui`, `lib` | Mã nguồn triển khai backend |
| `src/features/<domain>` | Mã nội bộ cùng phân hệ, public entrypoint của phân hệ khác, `components/shared`, `components/ui`, `lib` | `app`, mã nội bộ của phân hệ khác |
| `src/components/shared` | `components/shared`, `components/ui`, `lib` | `app`, `features` |
| `src/components/ui` | `components/ui`, `lib` | `app`, `features`, `components/shared` |
| `src/lib` | `lib` | `app`, `features`, `components` |

### Nguyên tắc kỹ thuật cốt lõi

- **Mặc định dùng Server Components:** Các trang và layout tổ hợp phân hệ ở phía server; ranh giới `"use client"` được giữ ở mức nhỏ nhất và tuyệt đối không import các module `server-only`.
- **Phân quyền UI theo nguyên tắc Fail-Closed:** Các cơ chế ẩn/khóa thao tác trên UI bám sát quyền RBAC từ backend nhằm đồng bộ trải nghiệm, nhưng không thay thế việc kiểm tra bảo mật ở phía server.
- **Tuân thủ chặt chẽ ranh giới API Contract:** Frontend không truy cập trực tiếp cơ sở dữ liệu của các service, không tự suy diễn chuyển đổi trạng thái nghiệp vụ, và luôn đi qua luồng xem trước/xác nhận của backend đối với các thao tác nhạy cảm hoặc do AI khởi tạo.
- **Tính hoàn thiện giao diện:** Mọi màn hình và thành phần UI đều phải đảm bảo đầy đủ song ngữ Việt/Anh (`vi.json`, `en.json`), tương thích chế độ Sáng/Tối (Light/Dark tokens) và hiển thị đáp ứng trên mọi kích thước màn hình (mobile, tablet, desktop).

---

## 4. Yêu cầu môi trường

- **Node.js** `22.x`
- **pnpm** `11.9.0`
- Hệ thống **LogiX-Backend** đang chạy và kết nối được qua API Gateway (mặc định `http://localhost:3000/api/v1`) để phục vụ xác thực, API nghiệp vụ, thông báo Socket.IO và AI Agent.
- **Bộ công cụ biên dịch native (tùy hệ điều hành):** Thư viện `better-sqlite3` (dùng bởi `@copilotkit/sqlite-runner`) là native addon của Node.js; cần đảm bảo máy có sẵn trình biên dịch C/C++ và Python nếu nền tảng không có sẵn file nhị phân dựng sẵn.

---

## 5. Hướng dẫn cài đặt và khởi chạy

### 1. Clone mã nguồn và cài đặt thư viện

```bash
git clone https://github.com/Yuhel187/LogiX-Frontend.git
cd LogiX-Frontend
pnpm install --frozen-lockfile
```

### 2. Cấu hình biến môi trường

Tạo tệp `.env.local` tại thư mục gốc của dự án với các giá trị cục bộ hoặc placeholder (tuyệt đối không commit thông tin bí mật lên repository):

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
NEXT_PUBLIC_WS_URL=http://localhost:3000
LOGIX_AGUI_BASE_URL=http://localhost:3000/api/v1/agent
NEXT_PUBLIC_COPILOTKIT_RUNTIME_URL=/api/copilotkit
COPILOTKIT_SQLITE_PATH=.data/threads.db
NEXT_PUBLIC_SHOW_TOOL_RESULTS=true
```

| Biến môi trường | Phạm vi | Giá trị mặc định | Mô tả |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | Client & Server | `http://localhost:3000/api/v1` | URL gốc của LogiX API Gateway. Hiển thị trên trình duyệt, không đặt thông tin bí mật tại đây. |
| `NEXT_PUBLIC_WS_URL` | Client | Origin của `NEXT_PUBLIC_API_URL` (dự phòng `http://localhost:3000`) | Địa chỉ máy chủ Socket.IO phục vụ thông báo thời gian thực. |
| `LOGIX_AGUI_BASE_URL` | Server | `http://localhost:3000/api/v1/agent` | Endpoint AG-UI phía backend được dùng bởi các Route Handler (`/api/copilotkit`, `/api/agent/threads`). |
| `NEXT_PUBLIC_COPILOTKIT_RUNTIME_URL` | Client | `/api/copilotkit` | Đường dẫn runtime của CopilotKit dùng trong giao diện trò chuyện. |
| `COPILOTKIT_SQLITE_PATH` | Server | `.data/threads.db` | Đường dẫn tệp cơ sở dữ liệu SQLite cục bộ lưu trạng thái luồng hội thoại CopilotKit. |
| `NEXT_PUBLIC_FORECAST_URL` | Client | `${NEXT_PUBLIC_API_URL}/forecast` | Tùy chọn ghi đè URL gốc cho các endpoint dự báo nhu cầu. |
| `NEXT_PUBLIC_SHOW_TOOL_RESULTS` | Client | `true` (dev) / `false` (prod) | Bật/tắt hiển thị dữ liệu kết quả thực thi tool thô của AI trong thanh bên Copilot. |

Telemetry của CopilotKit được tắt mặc định trong [`next.config.ts`](next.config.ts) (`COPILOTKIT_TELEMETRY_DISABLED=true`, `DO_NOT_TRACK=1`).

### 3. Khởi chạy ứng dụng

**Môi trường phát triển (Development):**

```bash
pnpm dev
```

Truy cập ứng dụng tại `http://localhost:3009`.

**Môi trường production (Build & Start):**

```bash
pnpm build
pnpm start
```

Ứng dụng phục vụ bản build production tại `http://localhost:3009`.

---

## 6. Tập lệnh & kiểm thử

| Lệnh | Cú pháp | Mục đích |
|---|---|---|
| `dev` | `pnpm dev` | Khởi chạy máy chủ phát triển Next.js ở cổng `3009` |
| `build` | `pnpm build` | Đóng gói ứng dụng Next.js cho môi trường production |
| `start` | `pnpm start` | Chạy máy chủ production ở cổng `3009` |
| `lint` | `pnpm lint` | Kiểm tra quy tắc mã nguồn bằng ESLint |
| `typecheck` | `pnpm typecheck` | Kiểm tra kiểu dữ liệu TypeScript (`tsc --noEmit`) |
| `test` | `pnpm test` | Chạy bộ kiểm thử đơn vị và schema bằng Vitest (`src/**/*.test.{ts,tsx}`) |
| `validate` | `pnpm validate` | Chạy tuần tự `pnpm lint && pnpm typecheck && pnpm build` |

### Quy trình CI & kiểm chứng

- GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) tự động chạy `pnpm lint`, `pnpm typecheck` và `pnpm build` trên mọi lần push và pull request (tương ứng với lệnh `pnpm validate` ở local).
- Các kiểm thử đơn vị, mapper, schema và phân quyền được chạy qua `pnpm test`.
- Các thay đổi ảnh hưởng đến giao diện trình duyệt cần được kiểm tra trực tiếp trên ứng dụng đang chạy với cả hai chế độ Sáng/Tối, hai ngôn ngữ Việt/Anh và các kích thước màn hình mobile/tablet/desktop.

---

## 7. Tài liệu nội bộ

- [`AGENTS.md`](AGENTS.md) — Phạm vi repository, tiêu chuẩn mã nguồn production và quy chuẩn UI
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Quy ước tổ chức mã nguồn, phân tầng và ma trận phụ thuộc
- [`docs/WORKFLOW.md`](docs/WORKFLOW.md) — Quy trình phát triển và kiểm chứng thay đổi
- [`docs/product/frontend-stack.md`](docs/product/frontend-stack.md) — Quy chuẩn stack và ranh giới liên repository
- [`docs/product/frontend-api-contract.md`](docs/product/frontend-api-contract.md) — Quy ước gọi API, ánh xạ DTO, xử lý lỗi và mutation
- [`docs/product/transport-api.md`](docs/product/transport-api.md) — Tài liệu API contract cho phân hệ vận tải và điều phối
- [`docs/product/driver-management-api.md`](docs/product/driver-management-api.md) — Tài liệu API contract cho quản lý và liên kết tài xế
- [`docs/decisions/0001-frontend-module-api-contract.md`](docs/decisions/0001-frontend-module-api-contract.md) — ADR về ranh giới module và API contract của frontend

---

## 8. Repository liên quan

- [LogiX-Backend](https://github.com/khailearntodev/LogiX-Backend) — Nền tảng backend microservices gồm 12 dịch vụ NestJS và FastAPI phụ trách nghiệp vụ logistics cốt lõi, truyền phát sự kiện, giám sát hệ thống và dịch vụ AI.
