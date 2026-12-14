import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  experienceSchema,
  identitySchema,
  projectSchema,
  skillGroupSchema,
} from "./schema";
import {
  contentViolations,
  dateViolations,
  formatViolation,
  schemaViolations,
  siteContent,
} from "./validate";
import { fixtureContent } from "./fixtures";

const TODAY = Date.UTC(2026, 7, 26);

const experiences = z.array(experienceSchema);

const experience = {
  role: { it: "Idraulico", en: "Plumber" },
  company: "Idraulica Rossi & Figli",
  location: "Remote",
  remote: true,
  period: { start: "2025-08" },
  channels: { cv: { it: ["Riparati tubi"], en: ["Fixed pipes"] } },
};

describe("schemaViolations", () => {
  it("finds nothing in a record that matches its schema", () => {
    expect(schemaViolations(experiences, [experience], "experiences")).toEqual(
      [],
    );
  });

  it("names every localized value that does not speak both languages", () => {
    expect(
      schemaViolations(
        experiences,
        [
          { ...experience, role: { it: "Consulente" } },
          {
            ...experience,
            channels: { cv: { it: ["Uno"], en: ["One"], fr: ["Un"] } },
          },
        ],
        "experiences",
      ),
    ).toEqual([
      {
        path: "experiences[0].role.en",
        message: "Invalid input: expected string, received undefined",
      },
      {
        path: "experiences[1].channels.cv",
        message: 'Unrecognized key: "fr"',
      },
    ]);
  });

  it("leaves plain values alone: a word that reads the same in every language is not localized", () => {
    expect(
      schemaViolations(
        experiences,
        [
          { ...experience, location: "Milano" },
          { ...experience, location: { it: "Milano", en: "Milan" } },
        ],
        "experiences",
      ),
    ).toEqual([]);
  });

  it("keeps notes in a single language: they are never published, so nothing to translate", () => {
    expect(
      schemaViolations(
        experiences,
        [
          { ...experience, notes: "Tutto quello che ricordo." },
          {
            ...experience,
            notes: { it: "Tutto quello che ricordo.", en: "All I remember." },
          },
        ],
        "experiences",
      ),
    ).toEqual([
      {
        path: "experiences[1].notes",
        message: "Invalid input: expected string, received object",
      },
    ]);
  });

  it("names a field that is missing, mistyped or misspelled", () => {
    const { cv } = experience.channels;

    expect(
      schemaViolations(
        experiences,
        [
          { ...experience, remote: "yes" },
          { ...experience, channels: { CV: cv } },
        ],
        "experiences",
      ),
    ).toEqual([
      {
        path: "experiences[0].remote",
        message: "Invalid input: expected boolean, received string",
      },
      {
        path: "experiences[1].channels.cv",
        message: "Invalid input: expected object, received undefined",
      },
      {
        path: "experiences[1].channels",
        message: 'Unrecognized key: "CV"',
      },
    ]);
  });

  it("names a date that YAML read as a number or a timestamp because it was left unquoted", () => {
    expect(
      schemaViolations(
        experiences,
        [
          { ...experience, period: { start: 2009 } },
          { ...experience, period: { start: new Date("2016-06-21") } },
        ],
        "experiences",
      ),
    ).toEqual([
      {
        path: "experiences[0].period.start",
        message: "Invalid input: expected string, received number",
      },
      {
        path: "experiences[1].period.start",
        message: "Invalid input: expected string, received Date",
      },
    ]);
  });

  it("names every skill graded with a level the marker cannot draw", () => {
    expect(
      schemaViolations(
        z.array(skillGroupSchema),
        [
          {
            category: { it: "Linguaggi", en: "Languages" },
            items: [
              { name: "PHP", level: "expert" },
              { name: "Go", level: "guru" },
            ],
          },
        ],
        "skills",
      ),
    ).toEqual([
      {
        path: "skills[0].items[1].level",
        message:
          'Invalid option: expected one of "proficient"|"advanced"|"expert"',
      },
    ]);
  });

  it("names a project that does not say whether it is mine or one I contribute to", () => {
    expect(
      schemaViolations(
        z.array(projectSchema),
        [
          {
            name: "Sifone Parlante",
            channels: {
              site: { it: "Un sensore", en: "A sensor" },
              cv: { it: "Un sensore", en: "A sensor" },
            },
            period: { start: "2018-11" },
            links: [],
          },
          {
            name: "OpenRaccordi",
            channels: {
              site: { it: "Raccordi da stampare", en: "Fittings to print" },
              cv: { it: "Raccordi da stampare", en: "Fittings to print" },
            },
            period: { start: "2019-07" },
            role: "owner",
            links: [],
          },
        ],
        "projects",
      ),
    ).toEqual([
      {
        path: "projects[0].role",
        message: 'Invalid option: expected one of "author"|"contributor"',
      },
      {
        path: "projects[1].role",
        message: 'Invalid option: expected one of "author"|"contributor"',
      },
    ]);
  });

  it("keeps the LinkedIn headline and about bilingual", () => {
    expect(
      schemaViolations(
        identitySchema,
        {
          name: "Mario Rossi",
          portrait: {
            src: "/photos/portrait.svg",
            alt: { it: "Mario sotto un lavello", en: "Mario under a sink" },
          },
          channels: {
            home: {
              headline: [["Master plumber"]],
              summary: { it: "Faccio l'idraulico", en: "I am a plumber" },
            },
            cv: {
              headline: "Master Plumber",
              summary: { it: "Idraulico dal 2006", en: "A plumber since 2006" },
            },
            linkedin: {
              headline: { it: "Trovo le perdite" },
              about: { en: "Pipes leak, I find where" },
            },
          },
        },
        "identity",
      ),
    ).toEqual([
      {
        path: "identity.channels.linkedin.headline.en",
        message: "Invalid input: expected string, received undefined",
      },
      {
        path: "identity.channels.linkedin.about.it",
        message: "Invalid input: expected string, received undefined",
      },
    ]);
  });

  it("keeps the LinkedIn text of a project bilingual, like the one of an experience", () => {
    expect(
      schemaViolations(
        z.array(projectSchema),
        [
          {
            name: "OpenRaccordi",
            period: { start: "2019-07" },
            role: "author",
            channels: {
              site: { it: "Raccordi da stampare", en: "Fittings to print" },
              cv: { it: "Raccordi da stampare", en: "Fittings to print" },
              linkedin: { it: "Libreria OpenSCAD open source" },
            },
            links: [],
          },
        ],
        "projects",
      ),
    ).toEqual([
      {
        path: "projects[0].channels.linkedin.en",
        message: "Invalid input: expected string, received undefined",
      },
    ]);
  });

  it("names a link whose LinkedIn media lacks the title or the description", () => {
    expect(
      schemaViolations(
        z.array(projectSchema),
        [
          {
            name: "Le Fontanelle di Borgo Sifone",
            period: { start: "2025-12" },
            role: "author",
            channels: {
              site: { it: "Una mappa", en: "A map" },
              cv: { it: "Una mappa", en: "A map" },
            },
            links: [
              {
                label: "fontanelle.example.com",
                url: "https://example.com/fontanelle",
                channels: { linkedin: { title: "Le Fontanelle" } },
              },
              {
                label: "fontanelle.example.com",
                url: "https://example.com/fontanelle",
                channels: { linkedin: { description: "La mappa" } },
              },
            ],
          },
        ],
        "projects",
      ),
    ).toEqual([
      {
        path: "projects[0].links[0].channels.linkedin.description",
        message: "Invalid input: expected string, received undefined",
      },
      {
        path: "projects[0].links[1].channels.linkedin.title",
        message: "Invalid input: expected string, received undefined",
      },
    ]);
  });

  it("names a project that does not say when it was worked on", () => {
    expect(
      schemaViolations(
        z.array(projectSchema),
        [
          {
            name: "OpenRaccordi",
            channels: {
              site: { it: "Raccordi da stampare", en: "Fittings to print" },
              cv: { it: "Raccordi da stampare", en: "Fittings to print" },
            },
            role: "author",
            links: [],
          },
        ],
        "projects",
      ),
    ).toEqual([
      {
        path: "projects[0].period",
        message: "Invalid input: expected object, received undefined",
      },
    ]);
  });
});

describe("dateViolations", () => {
  it("names every entry whose period cannot be placed on a timeline", () => {
    expect(
      dateViolations(
        [
          { period: { start: "2015-09", end: "2025-06" } },
          { period: { start: "2026-08" } },
          { period: { start: "nope" } },
          { period: { start: "2020", end: "2010" } },
        ],
        "experiences",
        TODAY,
      ),
    ).toEqual([
      { path: "experiences[2]", message: 'Invalid date: "nope"' },
      {
        path: "experiences[3]",
        message: 'Period ends before it starts: "2020" to "2010"',
      },
    ]);
  });
});

describe("contentViolations", () => {
  it("finds nothing to report in the content the site ships", () => {
    expect(contentViolations(siteContent, TODAY)).toEqual([]);
  });

  it("finds nothing to report in the fixtures, which stand in for it in a public clone", () => {
    expect(contentViolations(fixtureContent, TODAY)).toEqual([]);
  });

  it("names a collection that has no file", () => {
    expect(
      contentViolations({ ...fixtureContent, topics: undefined }, TODAY),
    ).toEqual([
      {
        path: "topics",
        message: "Invalid input: expected array, received undefined",
      },
    ]);
  });
});

describe("formatViolation", () => {
  it("reads as the path followed by what is wrong at it", () => {
    expect(
      formatViolation({
        path: "skills[0].items[1]",
        message: 'unknown level "guru"',
      }),
    ).toBe('skills[0].items[1]: unknown level "guru"');
  });
});
