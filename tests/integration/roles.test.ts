import { expect, test } from "vitest";
import type { Scope } from "../../src/discovery/contracts";
import { employerListing } from "../../src/discovery/providers/employers";

function listing(title: string, name = "India", scope: Scope = "india") {
  return employerListing(
    "greenhouse",
    {
      id: 42,
      title,
      location: { name },
      absolute_url: "https://job-boards.greenhouse.io/canonical/jobs/42",
      updated_at: "2026-11-02T11:40:31-05:00",
    },
    scope,
  );
}

test.each([
  "Graduate Engineer Trainee",
  "GET - Mechanical Engineer",
  "Associate Software Engineer",
  "Product Associate",
  "SDE I",
  "SDE-1",
  "SDE1",
  "Software Development Engineer I",
  "Apprentice Engineer",
  "Software Apprenticeship",
  "Data Analyst (Freshers)",
  "New Grad - Marketing",
  "Junior Associate Intern",
])("recognizes %s without inferring graduation eligibility", (title) => {
  expect(listing(title)).toMatchObject({
    role: title.endsWith("Intern") ? "internship" : "entry-level",
    cohorts: null,
    deadline: null,
  });
});

test.each([
  "Senior Associate Engineer",
  "Associate Director",
  "Associate Vice President",
  "SDE II",
  "SDE-10",
  "Principal SDE I",
  "Staff Apprentice",
  "Lead Associate",
  "Get Started with Us",
  "GET STARTED WITH US",
  "Associate Professor",
  "Intern Program Manager",
  "Software Engineer",
])("does not include %s", (title) => {
  expect(listing(title)).toBeUndefined();
});

test.each([
  "Bangalore, Karnataka",
  "Bengaluru, Karnataka, India",
  "Bengaluru, KA, IN",
  "Noida, Uttar Pradesh",
  "Pune, Maharashtra (Hybrid)",
  "Gurugram, Haryana, India",
  "Kochi, Kerala",
  "Hyderabad, Telangana",
  "New Delhi, Delhi",
  "Delhi NCR",
  "Mumbai, IN",
  "India - Remote",
  "Remote (India)",
  "Chennai, Tamil Nadu, India",
  "Bengaluru / Hyderabad",
])("recognizes %s for India only", (place) => {
  expect(listing("SQL Intern", place)?.region).toBe("yes");
  expect(listing("SQL Intern", place, "worldwide")).toBeUndefined();
});
test.each([
  "Hyderabad, Pakistan",
  "New Delhi, NY",
  "Remote except India",
  "India except Mumbai",
  "Indiana",
  "India, not India",
  "Delhi, Ontario",
  "Remote",
  "APAC",
  "IN",
  "Singapore / India",
  "Mumbai, excluding India",
])("does not infer India eligibility from %s", (place) => {
  expect(listing("SQL Intern", place)).toBeUndefined();
});
