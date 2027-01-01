package com.orbitastra.backend.controllers.identity;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.orbitastra.backend.common.access.ActionGate;
import com.orbitastra.backend.common.current.CurrentSchoolResolver;
import com.orbitastra.backend.common.current.IdTokenCookie;
import com.orbitastra.backend.common.web.PageResponse;
import com.orbitastra.backend.dto.identity.staffaccess.request.InviteStaffRequest;
import com.orbitastra.backend.dto.identity.staffaccess.request.MembershipSearchRequest;
import com.orbitastra.backend.dto.identity.staffaccess.request.MembershipStatusRequest;
import com.orbitastra.backend.dto.identity.staffaccess.response.InviteStaffResponse;
import com.orbitastra.backend.dto.identity.staffaccess.response.MembershipRowResponse;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.models.identity.UserAccount;
import com.orbitastra.backend.models.identity.enums.MembershipStatus;
import com.orbitastra.backend.services.identity.AuthService;
import com.orbitastra.backend.services.identity.SchoolAccessService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * Staff access (#12 to #16): a school's admin bringing its people in, and managing who can use the
 * school. The school is the one open in the sign-in; nobody names a school on the request.
 */
@RestController
@RequestMapping("/schools/current")
@RequiredArgsConstructor
public class SchoolAccessController {

    private final SchoolAccessService schoolAccessService;
    private final CurrentSchoolResolver currentSchool;
    private final ActionGate gate;
    private final IdTokenCookie idToken;

    /**
     * Endpoint #12 — invite a staff member, with their roles. A 6-digit code that works for 7 days goes
     * to their email. 200 with the invite; 400 ROLE_NOT_FOUND, STAFF_HAS_NO_EMAIL_OR_PHONE or STAFF_PHONE_INVALID; 401
     * NOT_SIGNED_IN; 403 NOT_ALLOWED; 404 STAFF_NOT_FOUND; 409 ALREADY_HAS_LOGIN,
     * EMAIL_AND_PHONE_ON_TWO_LOGINS, LOGIN_USED_BY_OTHER_STAFF, LOGIN_NOT_ACTIVE or NO_WAY_TO_SEND_CODE;
     * 429 CODE_REQUESTED_TOO_OFTEN when sent again within a minute.
     */
    @PostMapping("/staff/{staffId}/user-account")
    public ResponseEntity<InviteStaffResponse> inviteStaff(@PathVariable String staffId,
            @Valid @RequestBody InviteStaffRequest request, HttpServletRequest httpRequest) {

        //! Gate 1 — is the school itself live ---------------------------------------------
        //! Gate 2 — is the school paying --------------------------------------------------
        //! Gate 5 — is the caller an admin of this school ----------------------------------
        School school = currentSchool.require();
        gate.requireActiveSchool(school);
        gate.requireUsableSubscription(school);
        UserAccount admin = gate.requireSchoolAdmin(school,
                idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM),
                idToken.claim(httpRequest, AuthService.SESSION_CLAIM));

        return ResponseEntity.ok(schoolAccessService.inviteStaff(school, admin, staffId, request));
    }

    /**
     * Endpoint #15 — who can use this school, and who is invited, one page at a time. Filters:
     * ?status=, ?roleKey=, ?personType=; paging ?page=&size=&sort=. 200 with the page; 400 a bad
     * filter or page; 401 NOT_SIGNED_IN; 403 NOT_ALLOWED.
     *
     * <p>No live-or-paying gate: a suspended school can still see who it has, as with the staff list.
     */
    @GetMapping("/memberships")
    public ResponseEntity<PageResponse<MembershipRowResponse>> listMemberships(MembershipSearchRequest request,
            HttpServletRequest httpRequest) {

        //! Gate 5 — is the caller an admin of this school ----------------------------------
        School school = currentSchool.require();
        gate.requireSchoolAdmin(school,
                idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM),
                idToken.claim(httpRequest, AuthService.SESSION_CLAIM));

        return ResponseEntity.ok(schoolAccessService.listMemberships(school, request));
    }

    /**
     * Endpoint #16 — suspend somebody's use of this school. Their sign-ins with this school open end.
     * 200 with the row, as in #15; 400 REASON_REQUIRED; 403 NOT_ALLOWED; 404 MEMBERSHIP_NOT_FOUND; 409
     * CONCURRENT_MODIFICATION, STATUS_CHANGE_NOT_ALLOWED, ACCOUNT_OWNER_PROTECTED or OWN_ACCESS.
     *
     * <p>No live-or-paying gate on suspend, resume or end: a school that is suspended or unpaid must
     * still be able to take somebody's access away.
     */
    @PostMapping("/memberships/{membershipId}/suspend")
    public ResponseEntity<MembershipRowResponse> suspendMembership(@PathVariable String membershipId,
            @Valid @RequestBody MembershipStatusRequest request, HttpServletRequest httpRequest) {

        //! Gate 5 — is the caller an admin of this school ----------------------------------
        School school = currentSchool.require();
        UserAccount admin = gate.requireSchoolAdmin(school,
                idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM),
                idToken.claim(httpRequest, AuthService.SESSION_CLAIM));

        return ResponseEntity.ok(schoolAccessService.changeMembershipStatus(school, admin, membershipId,
                MembershipStatus.SUSPENDED, request));
    }

    /** Endpoint #16 — resume a suspended membership. The same answers as suspend; the reason is optional. */
    @PostMapping("/memberships/{membershipId}/resume")
    public ResponseEntity<MembershipRowResponse> resumeMembership(@PathVariable String membershipId,
            @Valid @RequestBody MembershipStatusRequest request, HttpServletRequest httpRequest) {

        //! Gate 5 — is the caller an admin of this school ----------------------------------
        School school = currentSchool.require();
        UserAccount admin = gate.requireSchoolAdmin(school,
                idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM),
                idToken.claim(httpRequest, AuthService.SESSION_CLAIM));

        return ResponseEntity.ok(schoolAccessService.changeMembershipStatus(school, admin, membershipId,
                MembershipStatus.ACTIVE, request));
    }

    /**
     * Endpoint #16 — end somebody's use of this school, or withdraw an invite. Their sign-ins with this
     * school open end. They can be invited back with #12. The same answers as suspend.
     */
    @PostMapping("/memberships/{membershipId}/end")
    public ResponseEntity<MembershipRowResponse> endMembership(@PathVariable String membershipId,
            @Valid @RequestBody MembershipStatusRequest request, HttpServletRequest httpRequest) {

        //! Gate 5 — is the caller an admin of this school ----------------------------------
        School school = currentSchool.require();
        UserAccount admin = gate.requireSchoolAdmin(school,
                idToken.claim(httpRequest, AuthService.ACCOUNT_CLAIM),
                idToken.claim(httpRequest, AuthService.SESSION_CLAIM));

        return ResponseEntity.ok(schoolAccessService.changeMembershipStatus(school, admin, membershipId,
                MembershipStatus.ENDED, request));
    }
}
