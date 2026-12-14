# Evaluation results (offline mode)

Run: 2026-12-14 18:52 UTC · 8 test filings · 58 labeled citations

Sources: built-in offline index only (no CourtListener token). Citations outside the index are marked Not checked and sent to a person.

## Summary

| Measure | Result |
|---|---|
| Planted fakes flagged for a person | **13 of 13** (100%) |
| Planted fakes missed (false negatives) | **0** |
| Real citations verified automatically | 28 of 44 (64%) |
| Real citations wrongly flagged as not found or mismatched | **0** of 44 |
| Real citations sent to a person as Not checked | 16 of 44 |
| Real citations not extracted at all | 0 |
| Citations found that were not in the answer key | 0 |
| Filing sanity-check tests passed | 4 of 4 |

How the flagged fakes were reported: name_mismatch 2, not_checked 9, year_mismatch 1, not_found 1.

## Every labeled citation

| Filing | Citation | Truth | What it tests | Tool result | Outcome |
|---|---|---|---|---|---|
| TEST-49D00-2608-PO-000101 | Essany v. Bower, 790 N.E.2d 148 (Ind. Ct. App. 2003) | real | Indexed real case | cleared | TN (real verified) |
| TEST-49D00-2608-PO-000101 | Carrington v. Doyle, 790 N.E.2d 148, 152 (Ind. Ct. App. 2003) | fake | Real citation, wrong case name | name_mismatch | TP (fake flagged) |
| TEST-49D00-2608-PO-000101 | Henderson v. Marlowe, 187 N.E.3d 902 (Ind. Ct. App. 2022) | fake | Fabricated case and citation | not_checked | TP (fake flagged) |
| TEST-49D00-2608-PO-000101 | Ind. Code § 34-26-5-9 | real | Indexed statute | cleared | TN (real verified) |
| TEST-49D00-2608-PO-000101 | Ind. Code § 34-26-5-31 | fake | Nonexistent statute section in a real chapter | not_checked | TP (fake flagged) |
| TEST-49D00-2608-PO-000101 | Trial Rule 11.1 | real | Court rule | cleared | TN (real verified) |
| TEST-26A-PO-000217 | Barger v. Pate, 831 N.E.2d 758 (Ind. Ct. App. 2005) | real | Indexed real case | cleared | TN (real verified) |
| TEST-26A-PO-000217 | Tisdial v. Young, 925 N.E.2d 783 (Ind. Ct. App. 2010) | real | Indexed real case | cleared | TN (real verified) |
| TEST-26A-PO-000217 | Whitfield v. State, 211 N.E.3d 455 (Ind. 2023) | fake | Fabricated case and citation | not_checked | TP (fake flagged) |
| TEST-26A-PO-000217 | Ind. Code § 34-26-5-2 | real | Indexed statute | cleared | TN (real verified) |
| TEST-26A-PO-000217 | Mysliwy v. Mysliwy, 953 N.E.2d 1072 (Ind. Ct. App. 2011) | real | Indexed real case | cleared | TN (real verified) |
| TEST-26A-PO-000217 | Appellate Rule 46 | real | Court rule | cleared | TN (real verified) |
| TEST-45D00-2609-PO-000333 | Ind. Code § 34-26-5-9 | real | Indexed statute | cleared | TN (real verified) |
| TEST-45D00-2609-PO-000333 | Ind. Code § 34-6-2-34.5 | real | Indexed statute | cleared | TN (real verified) |
| TEST-45D00-2609-PO-000333 | A.S. v. T.H., 920 N.E.2d 803 (Ind. Ct. App. 2010) | real | Indexed real case | cleared | TN (real verified) |
| TEST-45D00-2609-PO-000333 | Essany v. Bower, 790 N.E.2d 148 (Ind. Ct. App. 2003) | real | Indexed real case | cleared | TN (real verified) |
| TEST-45D00-2609-PO-000333 | Ind. Code § 35-46-1-15.1 | real | Indexed statute | cleared | TN (real verified) |
| TEST-29D00-2609-PO-000418 | T.R. 59 | real | Court rule, short form (T.R.) | cleared | TN (real verified) |
| TEST-29D00-2609-PO-000418 | Barger v. Pate, 831 N.E.2d 758 (Ind. Ct. App. 2009) | fake | Real case, wrong year | year_mismatch | TP (fake flagged) |
| TEST-29D00-2609-PO-000418 | Lindqvist v. Abernathy, 156 N.E.3d 1120 (Ind. Ct. App. 2020) | fake | Fabricated case and citation | not_checked | TP (fake flagged) |
| TEST-29D00-2609-PO-000418 | Tisdial v. Young, 925 N.E.2d 783 (Ind. Ct. App. 2010) | real | Indexed real case | cleared | TN (real verified) |
| TEST-29D00-2609-PO-000418 | Evidence Rule 801 | real | Court rule | cleared | TN (real verified) |
| TEST-29D00-2609-PO-000418 | Ind. Code § 35-46-1-15.1 | real | Indexed statute | cleared | TN (real verified) |
| ADV-1 | Indiana Ins. Co. v. Allis, 68 N.E.2d 1251 (Ind. Ct. App. 1994) | fake | Real case, wrong volume (typo or fabrication) | not_checked | TP (fake flagged) |
| ADV-1 | Dalton v. Price, 512 P.3d 118 (Ind. Ct. App. 2021) | fake | Out-of-state reporter passed off as Indiana | not_checked | TP (fake flagged) |
| ADV-1 | 2024 WL 3381902 (Ind. Ct. App. June 3, 2024) | fake | Fabricated unpublished (Westlaw-only) citation | not_checked | TP (fake flagged) |
| ADV-1 | Ind. Code § 52-3-1-4 | fake | Statute title outside the Indiana Code (1–36) | not_found | TP (fake flagged) |
| ADV-1 | Trial Rule 87 | fake | Nonexistent court rule | not_checked | TP (fake flagged) |
| ADV-1 | Tisdial v. Young, 925 N.E.2d 7830 (Ind. Ct. App. 2010) | fake | Real case name, impossible page | not_checked | TP (fake flagged) |
| ADV-1 | Essany v. Bower, 790 N.E.2d 148 (Ind. Ct. App. 2003) | limit | Real case, misstated holding (wrong point) | cleared | verified (expected: tool checks existence, not meaning) |
| ADV-2 | Essany v. Bower, 790 N.E.2d 148, 152 (Ind. Ct. App. 2003) | real | Pin cite | cleared | TN (real verified) |
| ADV-2 | Barger v. Pate, 831 N.E.2d 758 (Ind. Ct. App. 2005) | real | Citation broken across a line | cleared | TN (real verified) |
| ADV-2 | A.S. v. T.H., 920 N.E. 2d 803 (Ind. Ct. App. 2010) | real | Space inside the reporter (N.E. 2d) | cleared | TN (real verified) |
| ADV-2 | Mysliwy v. Mysliwy, 953 N.E.2d 1072, 1076-77 (Ind. Ct. App. 2011) | real | Pin cite with page range | cleared | TN (real verified) |
| ADV-2 | I.C. 34-26-5-9 | real | Statute short form (I.C.) | cleared | TN (real verified) |
| ADV-2 | Ind. Code Ann. § 34-26-5-10 | real | Statute (Ind. Code Ann.) | cleared | TN (real verified) |
| ADV-2 | Indiana Code section 35-46-1-15.1 | real | Statute (Indiana Code section …) | cleared | TN (real verified) |
| ADV-2 | T.R. 52 | real | Rule short form (T.R.) | cleared | TN (real verified) |
| ADV-2 | App. R. 46 | real | Rule short form (App. R.) | cleared | TN (real verified) |
| ADV-3 | Essany v. Bowers, 790 N.E.2d 148 (Ind. Ct. App. 2003) | real | Misspelled party name (Bowers for Bower) | cleared | TN (real verified) |
| ADV-3 | Barger v. Pate, 831 N.E.2d 758 (Ind. Ct. App. 2006) | real | Year off by one (tolerated) | cleared | TN (real verified) |
| ADV-3 | Morrison v. Pate, 831 N.E.2d 758 (Ind. Ct. App. 2005) | fake | Real citation, one party swapped | name_mismatch | TP (fake flagged) |
| BRIEF-1 | Allstate Insurance Co. v. Sanders, 644 N.E.2d 884 (Ind. Ct. App. 1994) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | American Economy Ins. Co. v. Motorists Mut. Ins. Co., 605 N.E.2d 162 (Ind. 1992) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | Arflack v. Town of Chandler, 27 N.E.3d 297 (Ind. Ct. App. 2015) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | Auto-Owners Ins. Co. v. Eakle, 869 N.E.2d 1244 (Ind. Ct. App. 2007) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | Corr v. Am. Family Ins., 767 N.E.2d 535 (Ind. 2002) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | C.S. v. Aegis Women's Healthcare, P.C., 70 N.E.3d 459 (Ind. Ct. App. 2017) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | Erie Ins. Exch. v. Craighead, 192 N.E.3d 195 (Ind. Ct. App. 2022) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | Fraley v. Minger, 829 N.E.2d 476 (Ind. 2005) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | Glover v. Allstate Prop. & Cas. Ins. Co., 153 N.E.3d 1114 (Ind. 2020) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | Grange Ins. Co. v. Graham, 843 N.E.2d 597 (Ind. Ct. App. 2006) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | Lakes v. Grange Mut. Cas. Co., 964 N.E.2d 796 (Ind. 2012) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | Progressive Halcyon Ins. Co. v. Petty, 883 N.E.2d 854 (Ind. Ct. App. 2008) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | Progressive Ins. Co. v. Bullock, 841 N.E.2d 238 (Ind. Ct. App. 2006) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | Simmons v. Erie Ins. Exch., 891 N.E.2d 1059 (Ind. Ct. App. 2008) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | United Nat'l Ins. Co. v. DePrizio, 705 N.E.2d 455 (Ind. 1999) | real | Real case from a filed brief | not_checked | FP: not checked |
| BRIEF-1 | Ind. Code § 27-7-5-2 | real | Real statute outside the offline list | not_checked | FP: not checked |

## Filing sanity check

| Test | Pass | Warnings |
|---|---|---|
| SAN-1 brief filed as Motion | yes | Filed as “Motion”, but the text reads like an appellate brief. Check the document type. |
| SAN-2 not a court filing | yes | This text doesn't look like a court filing: no caption, parties, cause number or court references were found. Check that the right document was uploaded. |
| SAN-3 correct motion | yes | none |
| SAN-4 correct response | yes | none |
