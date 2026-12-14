import { lazy, StrictMode, Suspense } from "react";
import { matchRoutes, useRoutes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LANDING_PATHS } from "./data/seoContent";
import PublicLayout from "./components/Layout";
import { PageLoader, ToastProvider } from "./components/ui";
import Home from "./pages/public/Home";

// Shared by the browser entry (main.jsx) and the build-time renderer
// (entry-server.jsx), so the prerendered HTML and the hydrated app are the
// same tree.

// Route-level code splitting: the admin dashboard never loads for guests.
// Each page can be preloaded so the current page's chunk is ready before the
// app hydrates (see page() and preloadRoute).
const load = {
  fleet: () => import("./pages/public/Fleet"),
  vehicle: () => import("./pages/public/VehicleDetail"),
  booking: () => import("./pages/public/Booking"),
  landing: () => import("./pages/public/LandingPage"),
  transfer: () => import("./pages/public/TransferService"),
  confirmation: () => import("./pages/public/Confirmation"),
  manage: () => import("./pages/public/ManageBooking"),
  paymentReturn: () => import("./pages/public/PaymentReturn"),
  info: () => import("./pages/public/InfoPages"),
  shell: () => import("./pages/admin/AdminShell"),
  overview: () => import("./pages/admin/Overview"),
  bookings: () => import("./pages/admin/Bookings"),
  bookingDetail: () => import("./pages/admin/BookingDetail"),
  vehicles: () => import("./pages/admin/Vehicles"),
  records: () => import("./pages/admin/Records"),
  reports: () => import("./pages/admin/Reports"),
  settings: () => import("./pages/admin/Settings"),
};
/**
 * A code-split page. It renders through React.lazy until its chunk is loaded;
 * after `Page.preload()` resolves it renders the module's component directly.
 * React.lazy always suspends once, even for a chunk that is already
 * downloaded, and that would put the loading spinner over the prerendered
 * page. The DOM is the same either way, so hydration is unaffected.
 */
function page(loader, name = "default") {
  let Loaded = null;
  const Lazy = lazy(() => loader().then((module) => ({ default: module[name] })));
  function Page(props) {
    return Loaded ? <Loaded {...props} /> : <Lazy {...props} />;
  }
  Page.preload = () => loader().then((module) => { Loaded = module[name]; });
  return Page;
}

const Fleet = page(load.fleet);
const VehicleDetail = page(load.vehicle);
const Booking = page(load.booking);
const LandingPage = page(load.landing);
const TransferService = page(load.transfer);
const Confirmation = page(load.confirmation);
const ManageBooking = page(load.manage);
const PaymentReturn = page(load.paymentReturn);
const About = page(load.info, "About");
const Contact = page(load.info, "Contact");
const BeforeYouRent = page(load.info, "BeforeYouRent");
const Privacy = page(load.info, "Privacy");
const Terms = page(load.info, "Terms");
const NotFound = page(load.info, "NotFound");

const AdminShell = page(load.shell, "AdminShell");
const AdminLogin = page(load.shell, "AdminLogin");
const Overview = page(load.overview);
const Bookings = page(load.bookings);
const BookingDetail = page(load.bookingDetail);
const VehicleList = page(load.vehicles, "VehicleList");
const VehicleForm = page(load.vehicles, "VehicleForm");
const Customers = page(load.records, "Customers");
const CustomerDetail = page(load.records, "CustomerDetail");
const Invoices = page(load.records, "Invoices");
const Payments = page(load.records, "Payments");
const Reports = page(load.reports);
const Settings = page(load.settings);

// `preload` is not used by React Router; preloadRoute() reads it.
const routes = [
  {
    element: <PublicLayout />,
    children: [
      { index: true, element: <Home /> },
      { path: "fleet", element: <Fleet />, preload: [Fleet.preload] },
      { path: "fleet/:slug", element: <VehicleDetail />, preload: [VehicleDetail.preload] },
      { path: "book", element: <Booking />, preload: [Booking.preload] },
      { path: "transfer", element: <TransferService />, preload: [TransferService.preload] },
      { path: "booking/confirmation/:bookingReference", element: <Confirmation />, preload: [Confirmation.preload] },
      { path: "booking/confirmation", element: <Confirmation />, preload: [Confirmation.preload] },
      { path: "booking/manage", element: <ManageBooking />, preload: [ManageBooking.preload] },
      { path: "invoice", element: <ManageBooking />, preload: [ManageBooking.preload] },
      { path: "payment/return", element: <PaymentReturn />, preload: [PaymentReturn.preload] },
      { path: "about", element: <About />, preload: [About.preload] },
      { path: "contact", element: <Contact />, preload: [Contact.preload] },
      { path: "before-you-rent", element: <BeforeYouRent />, preload: [BeforeYouRent.preload] },
      { path: "privacy", element: <Privacy />, preload: [Privacy.preload] },
      { path: "terms", element: <Terms />, preload: [Terms.preload] },
      ...LANDING_PATHS.map((path) => ({ path: path.slice(1), element: <LandingPage path={path} />, preload: [LandingPage.preload] })),
      { path: "*", element: <NotFound />, preload: [NotFound.preload] },
    ],
  },
  { path: "admin/login", element: <AdminLogin />, preload: [AdminLogin.preload] },
  {
    path: "admin",
    element: <AdminShell />,
    preload: [AdminShell.preload],
    children: [
      { index: true, element: <Overview />, preload: [Overview.preload] },
      { path: "bookings", element: <Bookings />, preload: [Bookings.preload] },
      { path: "bookings/:id", element: <BookingDetail />, preload: [BookingDetail.preload] },
      { path: "vehicles", element: <VehicleList />, preload: [VehicleList.preload] },
      { path: "vehicles/:id", element: <VehicleForm />, preload: [VehicleForm.preload] },
      { path: "customers", element: <Customers />, preload: [Customers.preload] },
      { path: "customers/:id", element: <CustomerDetail />, preload: [CustomerDetail.preload] },
      { path: "invoices", element: <Invoices />, preload: [Invoices.preload] },
      { path: "payments", element: <Payments />, preload: [Payments.preload] },
      { path: "reports", element: <Reports />, preload: [Reports.preload] },
      { path: "settings", element: <Settings />, preload: [Settings.preload] },
    ],
  },
];

/**
 * Loads the code-split pages that `pathname` renders. The browser entry and the
 * build-time renderer wait for this, so the page renders in one pass: the
 * prerendered page is taken over directly instead of via the loading spinner.
 */
export function preloadRoute(pathname) {
  const preloads = (matchRoutes(routes, pathname) || []).flatMap(({ route }) => route.preload || []);
  return Promise.all(preloads.map((preload) => preload())).catch(() => {});
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: (n, err) => n < 2 && !(err?.status >= 400 && err?.status < 500), refetchOnWindowFocus: false },
    },
  });
}

function AppRoutes() {
  return useRoutes(routes);
}

/** The whole app below the router (BrowserRouter in the browser, StaticRouter at build time). */
export default function App({ queryClient, Router, routerProps }) {
  return (
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <Router {...routerProps}>
            <Suspense fallback={<PageLoader />}>
              <AppRoutes />
            </Suspense>
          </Router>
        </ToastProvider>
      </QueryClientProvider>
    </StrictMode>
  );
}
