/** Anzeigetexte und Farbtöne für Status, Prioritäten usw. */
export type Tone = "gray" | "blue" | "violet" | "amber" | "orange" | "green" | "red" | "teal" | "brand";

export const TICKET_STATUS: Record<string, { label: string; tone: Tone }> = {
  neu: { label: "Neu", tone: "blue" },
  zugewiesen: { label: "Zugewiesen", tone: "violet" },
  in_bearbeitung: { label: "In Bearbeitung", tone: "amber" },
  warten_kunde: { label: "Warten auf Kunde", tone: "teal" },
  warten_drittanbieter: { label: "Warten auf Drittanbieter", tone: "orange" },
  geplant: { label: "Geplant", tone: "gray" },
  geloest: { label: "Gelöst", tone: "green" },
  abgeschlossen: { label: "Abgeschlossen", tone: "gray" },
  storniert: { label: "Storniert", tone: "gray" },
};
export const TICKET_STATUS_ORDER = ["neu", "zugewiesen", "in_bearbeitung", "warten_kunde", "warten_drittanbieter", "geplant", "geloest", "abgeschlossen", "storniert"];
export const OPEN_STATUSES = ["neu", "zugewiesen", "in_bearbeitung", "warten_kunde", "warten_drittanbieter", "geplant"];

export const PRIORITY: Record<string, { label: string; tone: Tone; level: number }> = {
  tief: { label: "Tief", tone: "gray", level: 1 },
  normal: { label: "Normal", tone: "blue", level: 2 },
  hoch: { label: "Hoch", tone: "orange", level: 3 },
  kritisch: { label: "Kritisch", tone: "red", level: 4 },
};
export const PRIORITY_ORDER = ["tief", "normal", "hoch", "kritisch"];

export const TICKET_SOURCE: Record<string, string> = {
  intern: "Intern", portal: "Kundenportal", email: "E-Mail", wartung: "Wartung", monitoring: "Monitoring", telefon: "Telefon",
};

export const ASSET_CATEGORY: Record<string, string> = {
  computer: "Computer", notebook: "Notebook", server: "Server", vm: "Virtuelle Maschine", firewall: "Firewall", switch: "Switch",
  access_point: "Access Point", drucker: "Drucker", monitor: "Monitor", smartphone: "Smartphone", tablet: "Tablet", nas: "NAS",
  usv: "USV", telefonanlage: "Telefonanlage", software: "Software", sonstiges: "Sonstiges",
};

export const ASSET_STATUS: Record<string, { label: string; tone: Tone }> = {
  bestellt: { label: "Bestellt", tone: "blue" },
  lager: { label: "Lager", tone: "gray" },
  in_betrieb: { label: "In Betrieb", tone: "green" },
  reparatur: { label: "Reparatur", tone: "amber" },
  ausser_betrieb: { label: "Ausser Betrieb", tone: "gray" },
  entsorgt: { label: "Entsorgt", tone: "gray" },
};

export const LIFECYCLE: Record<string, string> = { neu: "Neu", aktiv: "Aktiv", ersatz_geplant: "Ersatz geplant", end_of_life: "End of Life" };

export const CONTRACT_TYPE: Record<string, string> = {
  support: "Supportvertrag", wartung: "Wartungsvertrag", microsoft365: "Microsoft 365", software: "Software", internet: "Internet",
  telefonie: "Telefonie", hosting: "Hosting", garantie: "Garantie", leasing: "Leasing", sonstiges: "Sonstiges",
};
export const CONTRACT_STATUS: Record<string, { label: string; tone: Tone }> = {
  entwurf: { label: "Entwurf", tone: "gray" }, aktiv: { label: "Aktiv", tone: "green" }, gekuendigt: { label: "Gekündigt", tone: "orange" }, abgelaufen: { label: "Abgelaufen", tone: "gray" },
};

export const INTERVAL: Record<string, string> = {
  taeglich: "Täglich", woechentlich: "Wöchentlich", monatlich: "Monatlich", quartalsweise: "Quartalsweise", halbjaehrlich: "Halbjährlich", jaehrlich: "Jährlich",
};

export const PROJECT_STATUS: Record<string, { label: string; tone: Tone }> = {
  geplant: { label: "Geplant", tone: "blue" }, aktiv: { label: "Aktiv", tone: "amber" }, pausiert: { label: "Pausiert", tone: "gray" },
  abgeschlossen: { label: "Abgeschlossen", tone: "green" }, abgebrochen: { label: "Abgebrochen", tone: "gray" },
};
export const TASK_STATUS: Record<string, { label: string; tone: Tone }> = {
  offen: { label: "Offen", tone: "gray" }, in_arbeit: { label: "In Arbeit", tone: "amber" }, review: { label: "Review", tone: "violet" }, erledigt: { label: "Erledigt", tone: "green" },
};

export const DOC_STATUS: Record<string, { label: string; tone: Tone }> = {
  entwurf: { label: "Entwurf", tone: "gray" }, aktuell: { label: "Aktuell", tone: "green" }, ueberpruefung: { label: "Überprüfung", tone: "amber" }, veraltet: { label: "Veraltet", tone: "red" },
};
export const REQUIREMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  vollstaendig: { label: "Vollständig", tone: "green" }, unvollstaendig: { label: "Unvollständig", tone: "amber" },
  ueberpruefung: { label: "Überprüfung fällig", tone: "orange" }, fehlt: { label: "Fehlt", tone: "red" }, nicht_relevant: { label: "Nicht relevant", tone: "gray" },
};

export const BILLING_STATUS: Record<string, { label: string; tone: Tone }> = {
  offen: { label: "Offen", tone: "blue" }, freigegeben: { label: "Im Rapport", tone: "violet" }, verrechnet: { label: "Verrechnet", tone: "green" }, nicht_verrechenbar: { label: "Nicht verrechenbar", tone: "gray" },
};
export const INVOICE_STATUS: Record<string, { label: string; tone: Tone }> = {
  entwurf: { label: "Entwurf", tone: "gray" }, freigegeben: { label: "Freigegeben", tone: "blue" }, verrechnet: { label: "Verrechnet", tone: "green" }, storniert: { label: "Storniert", tone: "red" },
};
export const WORK_LOCATION: Record<string, string> = { remote: "Remote", vor_ort: "Vor Ort", intern: "Intern" };

const INTERVAL_PLURAL: Record<string, string> = { taeglich: "Tage", woechentlich: "Wochen", monatlich: "Monate", quartalsweise: "Quartale", halbjaehrlich: "Halbjahre", jaehrlich: "Jahre" };
export function intervalLabel(unit: string, count: number) {
  return count > 1 ? `alle ${count} ${INTERVAL_PLURAL[unit] ?? unit}` : INTERVAL[unit] ?? unit;
}
