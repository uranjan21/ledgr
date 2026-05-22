import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

import { useAuth } from "@/lib/auth";
import { api } from "@/api/client";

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
        }>("/api/auth/register", {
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
        }>("/api/auth/login", {
          email,
          password,
        });

        login(data);
      }

      navigate("/");
    } catch (err) {
      console.error(err);

      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#07110f] text-white">
      {/* =========================================
          BACKGROUND
      ========================================= */}

      {/* Base Gradient */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(24,94,75,0.34),transparent_42%),radial-gradient(circle_at_bottom_right,rgba(224,199,129,0.10),transparent_28%),linear-gradient(to_bottom,#07110f,#081512,#091816)]" />

      {/* Grid Texture */}
      <div className="absolute inset-0 opacity-[0.035] bg-[linear-gradient(to_right,#ffffff_1px,transparent_1px),linear-gradient(to_bottom,#ffffff_1px,transparent_1px)] bg-[size:48px_48px]" />

      {/* Noise Texture */}
      <div className="absolute inset-0 opacity-[0.025] mix-blend-soft-light [background-image:url('https://grainy-gradients.vercel.app/noise.svg')]" />

      {/* Glow Orbs */}
      <div className="absolute left-[-140px] top-[-120px] h-[340px] w-[340px] rounded-full bg-emerald-500/20 blur-3xl" />

      <div className="absolute bottom-[-160px] right-[-120px] h-[320px] w-[320px] rounded-full bg-amber-300/10 blur-3xl" />

      <div className="absolute left-[50%] top-[40%] h-[220px] w-[220px] -translate-x-1/2 rounded-full bg-teal-500/10 blur-3xl" />

      {/* =========================================
          CONTENT
      ========================================= */}

      <div className="relative z-10 flex min-h-screen items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.45,
            ease: "easeOut",
          }}
          className="w-full max-w-md"
        >
          <Card className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.045] backdrop-blur-2xl shadow-[0_0_0_1px_rgba(255,255,255,0.03),0_24px_80px_-32px_rgba(0,0,0,0.8)]">
            {/* Top Accent */}
            <div className="h-px w-full bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent" />

            <CardHeader className="space-y-6 pb-6 pt-8 text-center">
              {/* Logo */}
              <motion.div
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.05 }}
                className="mx-auto"
              >
                <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#10352d] to-[#123d35] shadow-[0_18px_50px_-20px_rgba(16,185,129,0.45)]">
                  <div className="absolute inset-0 rounded-2xl bg-white/[0.03]" />

                  <span className="relative text-xl font-semibold tracking-wide text-[#e0c781]">
                    CA
                  </span>
                </div>
              </motion.div>

              {/* Title */}
              <div className="space-y-2">
                <CardTitle className="text-3xl font-semibold tracking-tight text-white">
                  CA-Desk
                </CardTitle>

                <CardDescription className="mx-auto max-w-xs text-sm leading-relaxed text-zinc-400">
                  {isRegister
                    ? "Create your AI-native accounting workspace"
                    : "Sign in to manage clients, compliance and AI workflows"}
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="pb-8">
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* =========================================
                    REGISTER FIELDS
                ========================================= */}

                {isRegister && (
                  <>
                    <div className="space-y-2">
                      <Label
                        htmlFor="firmName"
                        className="text-sm font-medium text-zinc-300"
                      >
                        Firm Name
                      </Label>

                      <Input
                        id="firmName"
                        value={firmName}
                        onChange={(e) => setFirmName(e.target.value)}
                        required
                        placeholder="Enter your firm name"
                        className="h-11 rounded-xl border-white/10 bg-white/[0.03] text-white placeholder:text-zinc-500 focus-visible:border-emerald-500/40 focus-visible:ring-emerald-500/20"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label
                        htmlFor="caName"
                        className="text-sm font-medium text-zinc-300"
                      >
                        CA Name
                      </Label>

                      <Input
                        id="caName"
                        value={caName}
                        onChange={(e) => setCaName(e.target.value)}
                        required
                        placeholder="Enter your name"
                        className="h-11 rounded-xl border-white/10 bg-white/[0.03] text-white placeholder:text-zinc-500 focus-visible:border-emerald-500/40 focus-visible:ring-emerald-500/20"
                      />
                    </div>
                  </>
                )}

                {/* =========================================
                    EMAIL
                ========================================= */}

                <div className="space-y-2">
                  <Label
                    htmlFor="email"
                    className="text-sm font-medium text-zinc-300"
                  >
                    Email
                  </Label>

                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="Enter your email"
                    className="h-11 rounded-xl border-white/10 bg-white/[0.03] text-white placeholder:text-zinc-500 focus-visible:border-emerald-500/40 focus-visible:ring-emerald-500/20"
                  />
                </div>

                {/* =========================================
                    PASSWORD
                ========================================= */}

                <div className="space-y-2">
                  <Label
                    htmlFor="password"
                    className="text-sm font-medium text-zinc-300"
                  >
                    Password
                  </Label>

                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="Enter your password"
                    className="h-11 rounded-xl border-white/10 bg-white/[0.03] text-white placeholder:text-zinc-500 focus-visible:border-emerald-500/40 focus-visible:ring-emerald-500/20"
                  />
                </div>

                {/* =========================================
                    ERROR
                ========================================= */}

                {error && (
                  <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                    {error}
                  </div>
                )}

                {/* =========================================
                    BUTTON
                ========================================= */}

                <Button
                  type="submit"
                  disabled={loading}
                  className="mt-2 h-11 w-full rounded-xl border border-emerald-400/10 bg-gradient-to-r from-emerald-600 to-emerald-500 text-sm font-medium text-white shadow-[0_14px_34px_-14px_rgba(16,185,129,0.7)] transition-all duration-200 hover:scale-[1.01] hover:from-emerald-500 hover:to-emerald-400 active:scale-[0.99]"
                >
                  {loading
                    ? "Please wait..."
                    : isRegister
                      ? "Create Workspace"
                      : "Sign In"}
                </Button>
              </form>

              {/* =========================================
                  TOGGLE
              ========================================= */}

              <div className="mt-6 text-center">
                <button
                  onClick={() => {
                    setIsRegister(!isRegister);
                    setError("");
                  }}
                  className="text-sm text-zinc-400 transition-colors duration-200 hover:text-white"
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
