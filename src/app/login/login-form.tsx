"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type AuthActionState } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initialState: AuthActionState = {};

export function LoginForm({ initialError }: { initialError?: string }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [signInState, signInAction, isSignInPending] = useActionState(
    signIn,
    initialState
  );
  const [signUpState, signUpAction, isSignUpPending] = useActionState(
    signUp,
    initialState
  );

  const state = mode === "signin" ? signInState : signUpState;
  const action = mode === "signin" ? signInAction : signUpAction;
  const isPending = mode === "signin" ? isSignInPending : isSignUpPending;
  const errorMessage = state.error ?? initialError;

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-2xl">NoChoice</CardTitle>
        <CardDescription>
          {mode === "signin"
            ? "アカウントにログインして生活オートパイロットを開始"
            : "新規アカウントを作成（初期設定と17栄養素基準が自動生成されます）"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">メールアドレス</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">パスワード</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete={
                mode === "signin" ? "current-password" : "new-password"
              }
              required
              minLength={8}
              placeholder="8文字以上"
            />
          </div>

          {errorMessage && (
            <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {errorMessage}
            </p>
          )}

          {state.message && (
            <p className="rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
              {state.message}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending
              ? "処理中..."
              : mode === "signin"
                ? "ログイン"
                : "新規登録"}
          </Button>
        </form>

        <div className="mt-4 text-center text-sm text-muted-foreground">
          {mode === "signin" ? (
            <button
              type="button"
              onClick={() => setMode("signup")}
              className="underline hover:text-foreground"
            >
              アカウント未作成の方はこちら（新規登録）
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMode("signin")}
              className="underline hover:text-foreground"
            >
              すでにアカウントをお持ちの方はこちら（ログイン）
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
