package com.orbitastra.backend.common.current;

import org.springframework.stereotype.Component;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.models.core.enums.SchoolStatus;
import com.orbitastra.backend.repositories.core.school.SchoolRepository;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;

/**
 * Works out which school the caller belongs to, for every {@code /schools/current} endpoint.
 *
 * <p>This is Phase 0.2 of the plan in {@code controllers/core/README.md}, and it exists as one
 * class on purpose. Every school-facing endpoint needs the answer, and resolving it inline in
 * each controller would mean changing four places — then forty — the day real sessions arrive.
 * <b>That is what paid off twice:</b> the tenant moved from a header to a signed cookie, and then
 * the header was deleted outright, and the 116 call sites across 22 files never changed.
 *
 * <h2>There is exactly one source: the {@code idtoken} cookie</h2>
 *
 * <p>The {@code schoolId} claim of the verified cookie, and nothing else. <b>The
 * {@code X-School-Subdomain} header is gone</b> — not deprecated, not a fallback, not read. A
 * caller that sends it gets the same {@code TENANT_NOT_RESOLVED} refusal as a caller that sends
 * nothing, because as far as this class is concerned they did send nothing.
 *
 * <p><b>The practical consequence, stated plainly:</b> a client must sign in ({@code POST
 * /auth/sign-in}, or any other identity endpoint that ends in a sign-in) before it can reach any
 * school-scoped endpoint, and the claim is the school that sign-in opened. There is no way to name
 * a school on a single request, which is the point.
 *
 * <p><b>The cookie carries a document id, not a subdomain</b>, so the lookup is {@code findById}.
 * {@code School.id} is what every response calls {@code schoolId} and what {@code SchoolBase
 * .schoolId} is copied from, so the claim is already the right key — no translation, and one fewer
 * place to get a tenant wrong.
 *
 * <h2>Where the claim comes from — 2026-12-27</h2>
 *
 * <p><b>Only a real sign-in writes it.</b> {@code AuthService} puts {@code schoolId} in the token
 * after checking the password or the one-time code, and only from a membership that names that
 * school — so a token that says school A was issued to somebody who belongs to school A. The
 * development door that minted a token for any school a caller named ({@code POST /local-user})
 * was deleted on 2026-12-27; nothing else signs.
 *
 * <p>What this still does not check is whether the <i>session</i> is open: a token verifies for
 * the rest of its 15 minutes after a sign-out. {@code GET /auth/me} reads the session; the school
 * endpoints do not yet, and that is phase 5 of the identity plan.
 *
 * <p><b>Why the tenant is still not a path parameter.</b> {@code /schools/{id}} invites the bug
 * where an admin passes somebody else's id and edits their school. Resolving the tenant outside the
 * request path makes that structurally impossible — a caller cannot name a school they do not
 * belong to, because they never name one at all. The cookie keeps that property. Keep it.
 */
@Component
@RequiredArgsConstructor
public class CurrentSchoolResolver {

    /** The claim the cookie carries. Written by {@code AuthService} when a sign-in opens a school. */
    public static final String SCHOOL_CLAIM = "schoolId";

    private final SchoolRepository schools;
    private final IdTokenCookie idToken;
    private final HttpServletRequest request; //! ← injected ONCE, at startup this is helping to pass the request http here..

    /**
     * Returns the caller's school from the {@code idtoken} cookie.
     *
     * <p>400 when there is no usable cookie, 404 when it names a school that is not there. Unknown
     * ids are 404 rather than 403 so that nothing here reveals whether another school exists.
     */
    public School require() {
        //! A BAD COOKIE THROWS OUT OF HERE - forged, expired or corrupt is a refusal naming the
        //! reason, not a quiet "no school". There is nothing left to fall through to anyway.
        String schoolId = idToken.claim(request, SCHOOL_CLAIM);

        if (schoolId == null) {
            throw ApiException.badRequest("TENANT_NOT_RESOLVED",
                    "No school could be resolved for this request. Sign in to a school first, "
                            + "so the " + IdTokenCookie.COOKIE_NAME + " cookie names one.");
        }

        return schools.findById(schoolId)
                .orElseThrow(() -> ApiException.notFound("SCHOOL_NOT_FOUND",
                        "No school found for the id in the " + IdTokenCookie.COOKIE_NAME
                                + " cookie. It may have been deleted since you signed in — "
                                + "sign in again."));
    }

    /**
     * Allows a school's admin to edit school details only when the school is ACTIVE.
     * Suspended, closed, or inactive schools cannot update their details.
     */
    public School requireUsable() {
        School school = require();
        //! only edit if they are in ACTIVE , PROVISIONING state
        if (school.getStatus() != SchoolStatus.ACTIVE
                && school.getStatus() != SchoolStatus.PROVISIONING) {
            throw ApiException.conflict("SCHOOL_NOT_EDITABLE",
                    "This school is " + school.getStatus() + " and cannot be edited.");
        }
        return school;
    }
}
