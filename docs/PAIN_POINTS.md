# Researcher pain points: what the evidence says

Short notes behind the product choices. Validate with 5–10 interviews in your target group before going further.

## 1. Too much to read, too little time
- A large researcher survey (3,000+ responses) found people spend about 4 hours a week finding articles and 5 hours reading them, more than on doing research. Only 62% considered everything they read reliable.
  Source: https://phys.org/news/2019-08-results-impact-volumes-workload.html
- In a study of faculty, 78% named publication overload as their main challenge.
  Source: https://arxiv.org/pdf/1612.07863
- Interviewees in a 2025 study worried about missing key papers, found judging credibility labour-intensive, and said reference managers store papers but don't help synthesis.
  Source: https://arxiv.org/pdf/2508.15043

**Product angle:** fast triage on the page (is it trustworthy, who followed up), not another library.

## 2. Retracted papers keep getting cited
- In one case study, 96% of post-retraction citations to a retracted trial didn't mention the retraction, and citations kept coming 11 years later. The author's point: retraction status doesn't travel with the PDF.
  Source: https://news.illinois.edu/retracted-scientific-paper-persists-in-new-citations-study-finds/
- Retracted papers still end up in systematic reviews, and alerting review authors rarely got the reviews corrected.
  Source: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10982619/
- Crossref acquired the Retraction Watch database in 2023 and exposes retractions in its free REST API (`updated-by` field), so this is now checkable for free.
  Sources: https://www.crossref.org/documentation/retrieve-metadata/retraction-watch/ ,
  https://community.crossref.org/t/deprecating-retraction-watch-annotations-in-the-labs-api/15884

**Product angle:** the core feature. Warn on the page, and also flag retracted papers in a paper's reference list.

## 3. Paywalls
- In a survey of 3,304 researchers, looking for an open-access version was the most common way around a paywall. Over half had used shadow libraries, often because they were easier than legal routes.
  Sources: https://docta.ucm.es/entities/publication/a1713630-57be-4cfd-93d7-e1f199b24f13/full ,
  https://www.infodocket.com/?p=157807

**Product angle:** make the legal copy one click away (OpenAlex/Unpaywall data). Don't link to shadow libraries: it breaks Web Store policy and trust.

## 4. Admin and workflow friction
- Research office advisers estimated researchers spend about 45% of their time on admin.
  Source: https://exlibrisgroup.com/blog/the-new-challenges-facing-academic-researchers/

**Product angle:** small time-savers (one-click BibTeX/RIS), not a full reference manager.

## Ideas for later versions
1. **Reference-list scan for your own manuscript:** paste or upload a bibliography, flag retracted or corrected items before submission.
2. **Claims and limitations card:** AI summary of sample size, methods and stated limitations, linked to the text.
3. **Zotero direct save** via the Zotero connector API, with retraction alerts for papers already in a library.
4. **Follow-up alerts:** notify when a saved paper gets a correction, retraction, or a highly cited rebuttal.
5. **Predatory-journal signals:** DOAJ listing, indexing status, publisher history.
