import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AdminRoute } from "@/components/AdminRoute";

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: rpcMock },
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "test-admin" }, loading: false }),
}));

const renderProtectedPanel = (requiredRole: "admin" | "super_admin") =>
  render(
    <MemoryRouter initialEntries={["/protected"]}>
      <Routes>
        <Route
          path="/protected"
          element={
            <AdminRoute requiredRole={requiredRole}>
              <p>Protected panel</p>
            </AdminRoute>
          }
        />
        <Route path="/" element={<p>Home page</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("AdminRoute", () => {
  beforeEach(() => rpcMock.mockReset());

  it("keeps a deactivated regular admin out of the admin panel", async () => {
    let resolvePermission!: (result: { data: boolean; error: null }) => void;
    rpcMock.mockReturnValue(
      new Promise((resolve) => {
        resolvePermission = resolve;
      }),
    );

    renderProtectedPanel("admin");
    expect(screen.queryByText("Protected panel")).not.toBeInTheDocument();
    expect(rpcMock).toHaveBeenCalledWith("is_admin");

    resolvePermission({ data: false, error: null });
    expect(await screen.findByText("Home page")).toBeInTheDocument();
    expect(screen.queryByText("Protected panel")).not.toBeInTheDocument();
  });

  it("keeps a deactivated Super Admin out of the Super Admin panel", async () => {
    rpcMock.mockResolvedValue({ data: false, error: null });

    renderProtectedPanel("super_admin");

    expect(await screen.findByText("Home page")).toBeInTheDocument();
    expect(rpcMock).toHaveBeenCalledWith("is_super_admin");
    expect(screen.queryByText("Protected panel")).not.toBeInTheDocument();
  });

  it("allows an active admin into the admin panel", async () => {
    rpcMock.mockResolvedValue({ data: true, error: null });

    renderProtectedPanel("admin");

    expect(await screen.findByText("Protected panel")).toBeInTheDocument();
    expect(rpcMock).toHaveBeenCalledWith("is_admin");
  });
});