"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    setLoading(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Login failed");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md bg-white rounded-lg shadow p-8 space-y-4"
      >
        <h1 className="text-2xl font-bold text-[#1877f2] text-center">Feed Login</h1>
        <p className="text-sm text-gray-500 text-center">
          Demo: hasan.alivee@gmail.com / password123
        </p>
        {error && (
          <p className="text-red-600 text-sm bg-red-50 border border-red-100 rounded p-2">{error}</p>
        )}
        <label className="block text-sm">
          <span className="text-gray-700">Email</span>
          <input
            type="email"
            required
            className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="text-gray-700">Password</span>
          <input
            type="password"
            required
            className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-[#1877f2] text-white py-2 rounded-md font-semibold disabled:opacity-50"
        >
          {loading ? "Signing in…" : "Log in"}
        </button>
        <p className="text-center text-sm">
          <a href="/" className="text-[#1877f2] hover:underline">
            Back to feed
          </a>
        </p>
      </form>
    </div>
  );
}
