"use client";

import React, { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { ApiError } from "@/lib/api";

const DEMO_EMAIL = "abc@gmail.com";
const DEMO_PASSWORD = "abcdefghi";

/**
 * Renders a one-click button on auth screens that signs into the seeded
 * demo account immediately without requiring manual registration.
 */
export function DemoAccessButton({
  disabled,
  onError,
}: {
  disabled?: boolean;
  onError: (message: string | null) => void;
}) {
  const { login } = useAuth();
  const [loading, setLoading] = useState(false);

  const handleDemoLogin = async () => {
    onError(null);
    setLoading(true);
    try {
      await login(DEMO_EMAIL, DEMO_PASSWORD);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Failed to sign in with test credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-5 space-y-2.5 border-t border-subtle pt-5">
      <button
        type="button"
        disabled={disabled || loading}
        onClick={() => void handleDemoLogin()}
        className="btn-secondary min-h-[44px] w-full font-semibold"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
            Signing into demo account...
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
            Use Test Credentials
          </>
        )}
      </button>
      <p className="text-center font-mono text-xs text-muted">
        {DEMO_EMAIL} · {DEMO_PASSWORD}
      </p>
    </div>
  );
}
