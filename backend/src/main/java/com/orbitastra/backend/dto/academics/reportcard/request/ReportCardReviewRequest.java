package com.orbitastra.backend.dto.academics.reportcard.request;

import jakarta.validation.constraints.NotNull;

/**
 * What examination #33 needs to mark a card as reviewed.
 *
 * @param version <b>the card's version</b>, as #31 or #30 last gave it. A card changed since is
 *        refused, so nobody signs off a card they have not seen.
 */
public record ReportCardReviewRequest(@NotNull Long version) {
}
