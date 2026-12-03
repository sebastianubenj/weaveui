import { lazy, Suspense, useEffect, useLayoutEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";

import { Button, confirmEmailErrorMessage } from "@weaveui/ds";
import {
  registerAccount,
  requestPasswordReset,
  resendConfirmationEmail,
  signInAccount,
  updatePassword,
} from "@/lib/auth";
import { useAuth } from "@/lib/auth-context";
import { checkCompromisedPassword } from "@/lib/password-security";
import { AuthLayout } from "@/views/auth-layout";
import { PRODUCTS } from "@/lib/catalog";
import { clearBag } from "@/lib/bag";
import { PaymentMethodsProvider } from "@/lib/payment-methods-provider";
import { AddressesProvider } from "@/lib/addresses-provider";
import { useAddresses } from "@/lib/addresses-context";
import { usePaymentMethods } from "@/lib/payment-methods-context";
import type { ConfirmedOrder } from "@/views/order-confirmed/order-confirmed";

const ExpiredLink = lazy(() =>
  import("@/views/expired-link/expired-link").then(({ ExpiredLink }) => ({ default: ExpiredLink })),
);
const ForgotPassword = lazy(() =>
  import("@/views/forgot-password/forgot-password").then(({ ForgotPassword }) => ({ default: ForgotPassword })),
);
const Home = lazy(() =>
  import("@/views/home/home").then(({ Home }) => ({ default: Home })),
);
const Login = lazy(() =>
  import("@/views/login/login").then(({ Login }) => ({ default: Login })),
);
const PasswordUpdated = lazy(() =>
  import("@/views/password-updated/password-updated").then(({ PasswordUpdated }) => ({ default: PasswordUpdated })),
);
const Register = lazy(() =>
  import("@/views/register/register").then(({ Register }) => ({ default: Register })),
);
const ResetPassword = lazy(() =>
  import("@/views/reset-password/reset-password").then(({ ResetPassword }) => ({ default: ResetPassword })),
);

const EMAIL_NOT_CONFIRMED =
  "Confirm your email before signing in. Check your inbox for the confirmation link.";

function ScrollToTop() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}

function PageTitle() {
  const { pathname } = useLocation();
  let title: string | undefined;
  if (pathname === "/bag") title = "Bag";
  else if (pathname.startsWith("/checkout")) {
    title = ({ "/checkout": "Checkout", "/checkout/shipping": "Change shipping address", "/checkout/shipping/new": "Add new address", "/checkout/payment": "Change payment method", "/checkout/payment/new": "Add new card" } as Record<string, string>)[pathname] ?? "Checkout";
  } else if (pathname.startsWith("/saved-addresses")) {
    title = pathname === "/saved-addresses/new" ? "Add new address" : /^\/saved-addresses\/[^/]+\/edit$/.test(pathname) ? "Edit address" : "Saved addresses";
  } else if (pathname.startsWith("/payment-methods")) {
    title = pathname === "/payment-methods/new" ? "Add new card" : /^\/payment-methods\/[^/]+\/billing-address$/.test(pathname) ? "Edit billing address" : "Payment methods";
  } else if (pathname.startsWith("/products/")) {
    title = PRODUCTS.find(product => `/products/${product.id}` === pathname)?.name;
  } else {
    title = ({ "/order-confirmed": "Order confirmed", "/login": "Log in", "/register": "Create account", "/forgot-password": "Forgot password", "/reset-password": "Reset password", "/password-updated": "Password updated", "/expired-link": "Expired link" } as Record<string, string>)[pathname];
  }
  useEffect(() => { document.title = title ? `${title} | mood.` : "mood."; }, [title]);
  return null;
}

function StoreRoute({ showBag = false, showCheckout = false, showConfirmation = false, showSavedAddresses = false, showPaymentMethods = false }: { showBag?: boolean; showCheckout?: boolean; showConfirmation?: boolean; showSavedAddresses?: boolean; showPaymentMethods?: boolean }) {
  const { productId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const addresses = useAddresses();
  const cards = usePaymentMethods();
  const needsAddresses = showCheckout || showSavedAddresses || showPaymentMethods;
  const needsCards = showCheckout || showPaymentMethods;
  if ((needsAddresses && addresses.loading) || (needsCards && cards.loading)) return <div role="status">Loading saved information…</div>;
  if ((needsAddresses && addresses.loadError) || (needsCards && cards.loadError)) return <div><p role="alert">Unable to load your saved information. Please try again.</p><Button onClick={() => { if (addresses.loadError) addresses.retry(); if (cards.loadError) cards.retry(); }}>Try again</Button></div>;
  const confirmedOrder = showConfirmation ? location.state as ConfirmedOrder | null : null;
  if (showConfirmation && !confirmedOrder) return <Navigate to="/" replace />;
  const product = productId ? PRODUCTS.find((item) => item.id === productId) : undefined;
  if (productId && !product) return <Navigate to="/" replace />;
  return <Home product={product} showBag={showBag} showCheckout={showCheckout} showSavedAddresses={showSavedAddresses} showPaymentMethods={showPaymentMethods} onPaymentMethods={() => navigate("/payment-methods")} onSavedAddresses={() => navigate("/saved-addresses")} confirmedOrder={confirmedOrder ?? undefined} onConfirm={(order) => { clearBag(); navigate("/order-confirmed", { state: order, replace: true }); }} onContinueShopping={() => navigate("/")} onCheckout={() => navigate("/checkout")} onReview={() => navigate("/bag")} onSelectProduct={(id) => navigate(`/products/${id}`)} />;
}

function AuthLinkRedirect() {
  const { ready, linkError, clearLinkError } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!ready || !linkError) return;
    clearLinkError();
    navigate("/expired-link", { replace: true });
  }, [ready, linkError, clearLinkError, navigate]);

  return null;
}

function LoginRoute() {
  const navigate = useNavigate();
  const { ready, loggedIn } = useAuth();
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    if (ready && loggedIn) navigate("/", { replace: true });
  }, [ready, loggedIn, navigate]);

  return (
    <Login
      logoHref="/"
      forgotPasswordHref="/forgot-password"
      signUpHref="/register"
      notice={notice}
      onSubmit={async (values) => {
        setNotice(undefined);
        const result = await signInAccount(values);
        if (result === "email-not-confirmed") {
          setNotice(EMAIL_NOT_CONFIRMED);
          return;
        }
        if (result === "signed-in") {
          navigate("/");
          return;
        }
        return result;
      }}
    />
  );
}

function RegisterRoute() {
  const navigate = useNavigate();
  const [confirmationEmail, setConfirmationEmail] = useState<string>();
  const [confirmationSubmitting, setConfirmationSubmitting] = useState(false);
  const [confirmationError, setConfirmationError] = useState<string>();

  return (
    <Register
      logoHref="/"
      loginHref="/login"
      checkCompromisedPassword={checkCompromisedPassword}
      confirmationEmail={confirmationEmail}
      confirmationSubmitting={confirmationSubmitting}
      confirmationError={confirmationError}
      onResendConfirmation={async () => {
        if (!confirmationEmail || confirmationSubmitting) return;
        setConfirmationSubmitting(true);
        setConfirmationError(undefined);
        try {
          const result = await resendConfirmationEmail(confirmationEmail);
          setConfirmationError(confirmEmailErrorMessage(result === "sent" ? undefined : result));
        } catch {
          setConfirmationError(confirmEmailErrorMessage("network"));
        } finally {
          setConfirmationSubmitting(false);
        }
      }}
      onSubmit={async (values) => {
        setConfirmationError(undefined);
        const result = await registerAccount(values);
        if (result === "confirm-email") {
          setConfirmationEmail(values.email);
          return;
        }
        if (result === "signed-in") {
          navigate("/");
          return;
        }
        return result;
      }}
    />
  );
}

function ForgotPasswordRoute() {
  return (
    <ForgotPassword
      logoHref="/"
      loginHref="/login"
      onSubmit={async ({ email }) => {
        const result = await requestPasswordReset(email);
        if (result === "sent") return;
        return result;
      }}
    />
  );
}

function ResetPasswordRoute() {
  const navigate = useNavigate();
  const { ready, loggedIn, linkError, error, logOut, retry } = useAuth();
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    // Wait until the email-link exchange finishes. "Not logged in yet" is not
    // the same as an expired link while that exchange is still running.
    if (!ready || linkError || error || completing) return;
    if (!loggedIn) navigate("/expired-link", { replace: true });
  }, [ready, loggedIn, linkError, error, completing, navigate]);

  if (error && !loggedIn) return <AuthLayout logoHref="/"><Button onClick={retry}>Try again</Button></AuthLayout>;
  if (!ready || linkError || (!loggedIn && !completing)) return null;

  return (
    <ResetPassword
      logoHref="/"
      loginHref="/login"
      forgotPasswordHref="/forgot-password"
      checkCompromisedPassword={checkCompromisedPassword}
      onSubmit={async ({ password }) => {
        const result = await updatePassword(password);
        if (result === "updated") {
          setCompleting(true);
          await logOut();
          navigate("/password-updated", { replace: true });
          return;
        }
        if (result === "expired") {
          navigate("/expired-link", { replace: true });
          return;
        }
        return result;
      }}
    />
  );
}

function PasswordUpdatedRoute() {
  const { loggedIn, logOut } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  return (
    <PasswordUpdated
      logoHref="/"
      loginHref="/login"
      description={loggedIn ? "Your password was updated. Log out to sign in with your new password." : undefined}
      actionLabel={loggedIn ? (submitting ? "Logging out…" : "Log out") : undefined}
      onAction={loggedIn ? async (event) => {
        event.preventDefault();
        if (submitting) return;
        setSubmitting(true);
        const result = await logOut();
        setSubmitting(false);
        if (result === "signed-out") navigate("/login", { replace: true });
      } : undefined}
    />
  );
}

export function App() {
  return (
    <>
      <ScrollToTop />
      <PageTitle />
      <AuthLinkRedirect />
      <AddressesProvider><PaymentMethodsProvider><Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<StoreRoute />} />
          <Route path="/bag" element={<StoreRoute showBag />} />
          <Route path="/checkout/*" element={<StoreRoute showCheckout />} />
          <Route path="/saved-addresses/*" element={<StoreRoute showSavedAddresses />} />
          <Route path="/payment-methods/*" element={<StoreRoute showPaymentMethods />} />
          <Route path="/order-confirmed" element={<StoreRoute showConfirmation />} />
          <Route path="/products/:productId" element={<StoreRoute />} />
          <Route path="/login" element={<LoginRoute />} />
          <Route path="/register" element={<RegisterRoute />} />
          <Route path="/forgot-password" element={<ForgotPasswordRoute />} />
          <Route path="/reset-password" element={<ResetPasswordRoute />} />
          <Route
            path="/password-updated"
            element={<PasswordUpdatedRoute />}
          />
          <Route
            path="/expired-link"
            element={<ExpiredLink logoHref="/" forgotPasswordHref="/forgot-password" />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense></PaymentMethodsProvider></AddressesProvider>
    </>
  );
}
