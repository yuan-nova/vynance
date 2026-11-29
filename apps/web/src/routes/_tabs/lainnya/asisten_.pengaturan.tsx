import { createFileRoute } from "@tanstack/react-router"
import { AdvisorSettingsPage } from "@/pages/advisor/AdvisorSettingsPage"

export const Route = createFileRoute("/_tabs/lainnya/asisten_/pengaturan")({ component: AdvisorSettingsPage })
