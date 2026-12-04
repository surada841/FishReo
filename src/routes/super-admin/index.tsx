import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useFishReo } from "@/context/FishReoContext";

export const Route = createFileRoute("/super-admin/")({
  component: SuperAdminIndexRedirect,
});

function SuperAdminIndexRedirect() {
  const navigate = useNavigate();
  const { isHydrated, cloudRole, impersonation } = useFishReo();

  useEffect(() => {
    if (!isHydrated) return;
    if (cloudRole === "super_admin" && !impersonation) {
      void navigate({ to: "/super-admin/dashboard" });
    } else {
      void navigate({ to: "/super-admin/login" });
    }
  }, [cloudRole, impersonation, isHydrated, navigate]);

  return null;
}
