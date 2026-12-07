import {
  BookOpen,
  Briefcase,
  Bus,
  Coffee,
  Dumbbell,
  GraduationCap,
  Heart,
  ShoppingBag,
  ShowerHead,
  Sparkles,
  Stethoscope,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import type { CalendarKind } from "@/lib/types";

export const KIND_ICON: Record<CalendarKind, LucideIcon> = {
  class: GraduationCap,
  work: Briefcase,
  study: BookOpen,
  workout: Dumbbell,
  meal: UtensilsCrossed,
  free: Coffee,
  travel: Bus,
  social: Heart,
  appointment: Stethoscope,
  errand: ShoppingBag,
  routine: ShowerHead,
  other: Sparkles,
};
