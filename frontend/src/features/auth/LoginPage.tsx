import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { api } from "@/api/client";
import { motion } from "framer-motion";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";

export function LoginPage() {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firmName, setFirmName] = useState("");
  const [caName, setCaName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setError("");
    setLoading(true);

    try {
      if (isRegister) {
        const data = await api.post<{
          access_token: string;
          user_id: string;
          firm_id: string;
          role: string;
          name: string;
        }>("/auth/register", {
          email,
          password,
          firm_name: firmName,
          ca_name: caName,
        });

        login(data);
      } else {
        const data = await api.post<{
          access_token: string;
          user_id: string;
          firm_id: string;
          role: string;
          name: string;
        }>("/auth/login", {
          email,
          password,
        });

        login(data);
      }

      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#07110f] text-white">
      {/* Background Gradient */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(24,94,75,0.35),transparent_45%),radial-gradient(circle_at_bottom_right,rgba(224,199,129,0.12),transparent_30%)]" />

      {/* Grid Texture */}
      <div className="absolute inset-0 opacity-[0.04] bg-[linear-gradient(to_right,#ffffff_1px,transparent_1px),linear-gradient(to_bottom,#ffffff_1px,transparent_1px)] bg-[size:48px_48px]" />

      {/* Glow Orbs */}
      <div className="absolute left-[-120px] top-[-120px] h-[320px] w-[320px] rounded-full bg-emerald-500/20 blur-3xl" />
      <div className="absolute bottom-[-140px] right-[-100px] h-[300px] w-[300px] rounded-full bg-amber-300/10 blur-3xl" />

      {/* Content */}
      <div className="relative z-10 grid min-h-screen place-items-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-md"
        >
          <Card className="border border-white/10 bg-white/[0.04] backdrop-blur-2xl shadow-[0_0_0_1px_rgba(255,255,255,0.03)] rounded-2xl">
            <CardHeader className="space-y-5 text-center">
              {/* Logo */}
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#0f2f28] to-[#133d34] text-lg font-semibold tracking-wide text-[#e0c781] shadow-[0_10px_30px_-12px_rgba(16,185,129,0.45)]">
                CA
              </div>

              <div className="space-y-1">
                <CardTitle className="text-3xl font-semibold tracking-tight text-white">
                  CA-Desk
                </CardTitle>

                <CardDescription className="text-sm text-zinc-400">
                  {isRegister
                    ? "Create your AI-native CA workspace"
                    : "Sign in to continue your practice"}
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {isRegister && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="firmName" className="text-zinc-300">
                        Firm Name
                      </Label>

                      <Input
                        id="firmName"
                        value={firmName}
                        onChange={(e) => setFirmName(e.target.value)}
                        required
                        className="h-11 border-white/10 bg-white/[0.03] text-white placeholder:text-zinc-500 focus-visible:ring-emerald-500/40"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="caName" className="text-zinc-300">
                        CA Name
                      </Label>

                      <Input
                        id="caName"
                        value={caName}
                        onChange={(e) => setCaName(e.target.value)}
                        required
                        className="h-11 border-white/10 bg-white/[0.03] text-white placeholder:text-zinc-500 focus-visible:ring-emerald-500/40"
                      />
                    </div>
                  </>
                )}

                <div className="space-y-2">
                  <Label htmlFor="email" className="text-zinc-300">
                    Email
                  </Label>

                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="h-11 border-white/10 bg-white/[0.03] text-white placeholder:text-zinc-500 focus-visible:ring-emerald-500/40"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password" className="text-zinc-300">
                    Password
                  </Label>

                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="h-11 border-white/10 bg-white/[0.03] text-white placeholder:text-zinc-500 focus-visible:ring-emerald-500/40"
                  />
                </div>

                {error && <p className="text-sm text-red-400">{error}</p>}

                <Button
                  type="submit"
                  disabled={loading}
                  className="h-11 w-full rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-[0_12px_32px_-12px_rgba(16,185,129,0.65)] transition-all hover:scale-[1.01] hover:from-emerald-500 hover:to-emerald-400"
                >
                  {loading
                    ? "Please wait..."
                    : isRegister
                      ? "Create Workspace"
                      : "Sign In"}
                </Button>
              </form>

              <div className="mt-6 text-center">
                <button
                  onClick={() => {
                    setIsRegister(!isRegister);
                    setError("");
                  }}
                  className="text-sm text-zinc-400 transition-colors hover:text-white"
                >
                  {isRegister
                    ? "Already have an account? Sign in"
                    : "Don't have an account? Register"}
                </button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
