export type RunResult = {
  date: string;
  birthdayCount: number;
  sent: string[];
  errors: { nombre: string; error: string }[];
  confirmationSent: boolean;
  skippedNoBirthdays: boolean;
};
