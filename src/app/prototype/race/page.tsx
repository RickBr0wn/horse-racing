// PROTOTYPE: throwaway route for judging race animation. Not linked from the app.
// Three presentations of the same scripted race, switchable via ?variant=A|B|C.
import { notFound } from "next/navigation"
import { Suspense } from "react"
import RacePrototype from "./RacePrototype"

export default async function RacePrototypePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  if (process.env.NODE_ENV === "production") notFound()
  const { variant } = await searchParams
  return (
    <Suspense>
      <RacePrototype variant={typeof variant === "string" ? variant : "C"} />
    </Suspense>
  )
}
