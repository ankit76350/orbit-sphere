package com.orbitastra.backend.services.identity;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.orbitastra.backend.common.error.exception.ApiException;
import com.orbitastra.backend.common.mail.EmailSender;
import com.orbitastra.backend.common.text.TextHelper;
import com.orbitastra.backend.common.time.Dates;
import com.orbitastra.backend.common.web.PageResponse;
import com.orbitastra.backend.dto.identity.staffaccess.request.InviteStaffRequest;
import com.orbitastra.backend.dto.identity.staffaccess.request.MembershipSearchRequest;
import com.orbitastra.backend.dto.identity.staffaccess.request.MembershipStatusRequest;
import com.orbitastra.backend.dto.identity.staffaccess.response.InviteStaffResponse;
import com.orbitastra.backend.dto.identity.staffaccess.response.MembershipRowResponse;
import com.orbitastra.backend.models.core.School;
import com.orbitastra.backend.models.identity.OneTimeCode;
import com.orbitastra.backend.models.identity.AuthSession;
import com.orbitastra.backend.models.identity.Role;
import com.orbitastra.backend.models.identity.SchoolMembership;
import com.orbitastra.backend.models.identity.UserAccount;
import com.orbitastra.backend.models.identity.embedded.RoleDefinition;
import com.orbitastra.backend.models.identity.enums.MembershipStatus;
import com.orbitastra.backend.models.identity.enums.OneTimeCodePurpose;
import com.orbitastra.backend.models.identity.enums.PersonType;
import com.orbitastra.backend.models.identity.enums.SessionEndReason;
import com.orbitastra.backend.models.identity.enums.UserAccountStatus;
import com.orbitastra.backend.models.people.staff.Staff;
import com.orbitastra.backend.repositories.identity.RoleRepository;
import com.orbitastra.backend.repositories.identity.authsession.AuthSessionRepository;
import com.orbitastra.backend.repositories.identity.onetimecode.OneTimeCodeRepository;
import com.orbitastra.backend.repositories.identity.schoolmembership.SchoolMembershipRepository;
import com.orbitastra.backend.repositories.identity.useraccount.UserAccountRepository;
import com.orbitastra.backend.repositories.people.staff.StaffRepository;
import com.orbitastra.backend.services.identity.utils.AuthServiceUtils;
import com.orbitastra.backend.services.identity.utils.SchoolAccessServiceUtils;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Staff access: a school bringing its own people in, and managing who can use it (#12 to #16).
 *
 * <p>Only a SCHOOL_ADMIN of the school that is open in the sign-in may use these. A school only ever
 * changes its own memberships, never somebody's login: the password is always the person's own.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SchoolAccessService {

    /** How long an invite code works. */
    public static final Duration INVITE_CODE_WORKS_FOR = Duration.ofDays(7);

    /** What #15 may be sorted by: the name a caller types, then the field on the document. */
    private static final Map<String, String> SORTABLE_MEMBERSHIP_FIELDS = new LinkedHashMap<>();

    static {
        SORTABLE_MEMBERSHIP_FIELDS.put("createdat", "createdAt");
        SORTABLE_MEMBERSHIP_FIELDS.put("joinedat", "joinedAt");
        SORTABLE_MEMBERSHIP_FIELDS.put("lastusedat", "lastUsedAt");
        SORTABLE_MEMBERSHIP_FIELDS.put("status", "status");
    }

    /** The same names as a sentence, for the refusal. */
    private static final String SORTABLE_MEMBERSHIP_FIELD_NAMES = String.join(", ", SORTABLE_MEMBERSHIP_FIELDS.values());

    /** The newest first. The id breaks ties, so a row never shows on two pages. */
    private static final Sort MEMBERSHIP_ORDER = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));

    private final UserAccountRepository accounts;
    private final AuthSessionRepository sessions;
    private final SchoolMembershipRepository memberships;
    private final OneTimeCodeRepository codes;
    private final StaffRepository staff;
    private final RoleRepository roles;
    private final AuthServiceUtils utils;
    private final SchoolAccessServiceUtils accessUtils;
    private final EmailSender emails;

    /**
     * Endpoint #12 — invite a staff member to use the school, with the roles they will have.
     *
     * <p>The email and phone come from their staff record. If either already has an Orbit Sphere login
     * (a teacher who also works at another school, or a parent here), the invite joins that login, and
     * they accept with their own password. Otherwise a new login is made, INVITED, with no password.
     *
     * <p>A 6-digit code that works for 7 days goes to their email. Somebody with no email and no other
     * school gets the code shown to the admin instead, once. Somebody already invited and not yet
     * joined is sent a new code, and their roles are replaced. Somebody whose access was ended (#16)
     * is invited back on the same row.
     *
     * <p>{@code @Transactional}: the login, the membership and the code are saved together. The email is
     * sent last.
     *
     * @param school the school open in the sign-in; the controller has already checked it is live and
     *               paying
     * @param admin  the school admin doing it; the controller's gate 5 has already checked that
     */
    @Transactional
    public InviteStaffResponse inviteStaff(School school, UserAccount admin, String staffDocsId,
            InviteStaffRequest request) {

        Instant now = Instant.now();

        //! Step 1 - the staff member, in this school only
        log.info("[inviteStaff] Step 1: Finding staff member {}", staffDocsId);
        // TODO: read staff
        Staff person = staff.findByIdAndSchoolId(staffDocsId, school.getId())
                .orElseThrow(() -> ApiException.notFound("STAFF_NOT_FOUND",
                        "No staff member with this id in your school. Add them as staff first."));

        //! Step 2 - every role must be an active role of this school. Repeats are dropped.
        List<String> roleKeys = new ArrayList<>(new LinkedHashSet<>(
                request.roleKeys().stream().map(String::trim).toList()));
        // TODO: read roles
        Role schoolRoles = roles.findBySchoolId(school.getId()).orElse(null);
        Set<String> activeKeys = schoolRoles == null ? Set.of()
                : schoolRoles.getRoles().stream()
                        .filter(role -> Boolean.TRUE.equals(role.getActive()))
                        .map(RoleDefinition::getRoleKey)
                        .collect(Collectors.toSet());
        List<String> unknown = roleKeys.stream().filter(key -> !activeKeys.contains(key)).toList();
        if (!unknown.isEmpty()) {
            throw ApiException.badRequest("ROLE_NOT_FOUND",
                    "These are not active roles of your school: " + String.join(", ", unknown)
                            + ". Your school's roles are: " + String.join(", ", activeKeys.stream().sorted().toList())
                            + ".");
        }

        //! Step 3 - have they been given a login here already? Waiting on an invite means send it
        //! again. Ended (#16) means invite them back: the same row starts again as INVITED. Active or
        //! suspended means they already have one.
        // TODO: read school membership
        SchoolMembership membership = memberships
                .findBySchoolIdAndPersonTypeAndPersonDocsId(school.getId(), PersonType.STAFF, person.getId())
                .orElse(null);
        boolean sentAgain = membership != null && membership.getStatus() == MembershipStatus.INVITED;
        boolean invitedBack = membership != null && membership.getStatus() == MembershipStatus.ENDED;
        if (membership != null && !sentAgain && !invitedBack) {
            throw ApiException.conflict("ALREADY_HAS_LOGIN",
                    person.getFullName() + " already has a login for this school, and it is "
                            + membership.getStatus() + ". There is nothing to invite."
                            + (membership.getStatus() == MembershipStatus.SUSPENDED
                                    ? " To let them back in, resume their access instead."
                                    : " Their access is changed from the list of people who can use the school."));
        }

        //! Step 4 - the login the invite joins: the one already invited, or the one their email or
        //! phone already has, or none and a new one is made
        log.info("[inviteStaff] Step 2: Finding the login for staff member {}", person.getId());
        String staffEmail = TextHelper.lowercaseOrNull(person.getEmailAddress());
        //! The staff record keeps the phone as the school typed it ("9876543210"); a login keeps it
        //! as "+919876543210". Put it in the login's form first, or the two never match: an existing
        //! login would be missed and a new one saved with a phone nobody can sign in with.
        String staffPhone;
        try {
            staffPhone = utils.normalisePhone(person.getPhoneNumber());
        } catch (ApiException notAMobile) {
            if (staffEmail == null) {
                throw ApiException.badRequest("STAFF_PHONE_INVALID",
                        person.getFullName() + "'s phone on their staff record, '" + person.getPhoneNumber()
                                + "', is not a mobile number they could sign in with, and they have no email. "
                                + "Correct the staff record first.");
            }
            // A landline beside a good email: the invite goes by email, and the login gets no phone.
            staffPhone = null;
        }
        UserAccount account;
        if (membership != null) {
            // TODO: read user account
            account = accounts.findById(membership.getUserAccountDocsId()).orElse(null);
        } else {
            if (staffEmail == null && staffPhone == null) {
                throw ApiException.badRequest("STAFF_HAS_NO_EMAIL_OR_PHONE",
                        person.getFullName() + " has no email and no phone on their staff record, so "
                                + "they would have nothing to sign in with. Add one to the staff record first.");
            }
            // TODO: read user account
            UserAccount byEmail = staffEmail == null ? null : accounts.findByNormalizedEmail(staffEmail).orElse(null);
            // TODO: read user account
            UserAccount byPhone = staffPhone == null ? null : accounts.findByNormalizedPhone(staffPhone).orElse(null);
            if (byEmail != null && byPhone != null && !byEmail.getId().equals(byPhone.getId())) {
                throw ApiException.conflict("EMAIL_AND_PHONE_ON_TWO_LOGINS",
                        "The email and the phone on " + person.getFullName() + "'s staff record belong to "
                                + "two different Orbit Sphere logins. Correct the staff record so both are "
                                + "this person's own, then invite again.");
            }
            account = byEmail != null ? byEmail : byPhone;
        }
        //! ACTIVE only, the same test #13 makes. A sign-up never finished (PENDING_VERIFICATION) has
        //! no proven password, so #13 lets them choose one: the email must say so too.
        boolean hadLoginAlready = account != null && account.getStatus() == UserAccountStatus.ACTIVE;
        if (account != null && (account.getStatus() == UserAccountStatus.SUSPENDED
                || account.getStatus() == UserAccountStatus.DISABLED)) {
            throw ApiException.conflict("LOGIN_NOT_ACTIVE",
                    person.getFullName() + "'s Orbit Sphere login has been turned off, so they cannot be "
                            + "invited. Contact support.");
        }

        //! Step 5 - the other schools of that login: it may not be staff here twice, and a code is
        //! only shown to the admin when it is in no other school
        // TODO: read school memberships
        List<SchoolMembership> theirMemberships = account == null ? List.of()
                : memberships.findByUserAccountDocsId(account.getId());
        boolean staffHereAlready = theirMemberships.stream().anyMatch(m -> school.getId().equals(m.getSchoolId())
                && m.getPersonType() == PersonType.STAFF && !person.getId().equals(m.getPersonDocsId()));
        if (staffHereAlready) {
            throw ApiException.conflict("LOGIN_USED_BY_OTHER_STAFF",
                    "The email or phone on " + person.getFullName() + "'s staff record is already the login "
                            + "of another staff member of this school. Correct the staff record first.");
        }
        boolean inOtherSchool = theirMemberships.stream().anyMatch(m -> !school.getId().equals(m.getSchoolId()));

        //! Step 6 - where the code goes: the login's own email, else the one on the staff record. With
        //! neither, the admin sees it, but only when no other school uses that login: otherwise this
        //! school's admin could get into it.
        String sendTo = account != null && account.getNormalizedEmail() != null ? account.getNormalizedEmail() : staffEmail;
        boolean showCode = sendTo == null && !inOtherSchool;
        if (sendTo == null && inOtherSchool) {
            throw ApiException.conflict("NO_WAY_TO_SEND_CODE",
                    person.getFullName() + " has no email, and their login is used by another school, so "
                            + "the code cannot be shown to you. Add an email to their staff record, then "
                            + "invite again.");
        }

        //! Step 7 - not too many codes. Only a code sent again can be too soon.
        OneTimeCode codeRow = null;
        if (membership != null && account != null) {
            // TODO: read one time code
            codeRow = codes.findByUserAccountDocsIdAndPurposeAndSchoolMembershipDocsId(
                    account.getId(), OneTimeCodePurpose.INVITE, membership.getId()).orElse(null);
        }
        if (codeRow != null) {
            utils.checkCodeNotAskedTooOften(codeRow, now);
        }

        //! Step 8 - get the login, the membership and the code ready
        log.info("[inviteStaff] Step 3: Preparing the invite for staff member {}", person.getId());
        if (account == null) {
            account = UserAccount.builder()
                    .fullName(person.getFullName())
                    .normalizedEmail(staffEmail)
                    .normalizedPhone(staffPhone)
                    .status(UserAccountStatus.INVITED)
                    .build();
        }
        if (membership == null) {
            membership = SchoolMembership.builder()
                    .schoolId(school.getId())
                    .personType(PersonType.STAFF)
                    .personDocsId(person.getId())
                    .status(MembershipStatus.INVITED)
                    .build();
        }
        if (invitedBack) {
            membership.setStatus(MembershipStatus.INVITED);
            membership.setJoinedAt(null);
            membership.setStatusReason(null);
        }
        membership.setRoleKeys(roleKeys);
        membership.setStatusChangedByDocsId(admin.getId());
        membership.setStatusChangedAt(now);

        String code = utils.newCode();
        if (codeRow == null) {
            codeRow = OneTimeCode.builder().purpose(OneTimeCodePurpose.INVITE).build();
        }
        utils.putNewCodeOn(codeRow, code, INVITE_CODE_WORKS_FOR, now);

        //! Step 9 - save them together, so there is never an invite without its code
        UserAccount savedAccount = account;
        if (account.getId() == null) {
            // TODO: insert user account
            savedAccount = accounts.save(account);
        }
        membership.setUserAccountDocsId(savedAccount.getId());
        // TODO: insert school membership (or update it, when sent again)
        SchoolMembership savedMembership = memberships.save(membership);

        codeRow.setUserAccountDocsId(savedAccount.getId());
        codeRow.setSchoolMembershipDocsId(savedMembership.getId());
        // TODO: insert one time code (or update it, when sent again)
        OneTimeCode savedCode = codes.save(codeRow);
        log.info("[inviteStaff] Step 4: Invite {} saved for staff member {}", savedMembership.getId(), person.getId());

        //! Step 10 - email the code. Always the LAST thing: an email cannot be taken back.
        String worksUntil = Dates.readable(savedCode.getExpiresAt(), school.getDefaultTimeZone());
        boolean emailed = false;
        if (sendTo != null) {
            String login = sendTo;
            emailed = emails.send(sendTo, "You are invited to " + school.getSchoolName() + " on Orbit Sphere",
                    accessUtils.inviteEmailText(person.getFullName(), admin.getFullName(), school.getSchoolName(),
                            roleKeys, login, code, worksUntil, hadLoginAlready, sentAgain));
        }
        log.info("[inviteStaff] Step 5: Invite {} {}", savedMembership.getId(),
                emailed ? "emailed" : showCode ? "code shown to the admin" : "not emailed");
        String nextStep = accessUtils.inviteNextStep(sendTo, emailed, emails.isEnabled(), showCode, worksUntil);

        return new InviteStaffResponse(savedMembership.getId(), savedAccount.getId(), person.getId(),
                person.getFullName(), savedMembership.getStatus(), savedMembership.getRoleKeys(), hadLoginAlready,
                sentAgain, savedCode.getExpiresAt(), emailed, showCode ? code : null, nextStep);
    }

    /**
     * Endpoint #15 — who can use this school, and who is invited: one page of its memberships, each
     * with the name and contact of its login. Filtered by status, role and kind of person.
     *
     * <p>Not sorted by name: the name is on the login, in another collection, and sorting by it would
     * mean reading every login of the school for every page. The newest come first.
     *
     * @param school the school open in the sign-in; the controller's gate 5 has already checked the
     *               caller is its admin
     */
    public PageResponse<MembershipRowResponse> listMemberships(School school, MembershipSearchRequest request) {

        //! Step 1 - the paging and the order, checked before anything is read
        Pageable pageable = PageResponse.pageableOf(request.page(), request.size(), request.sort(),
                SORTABLE_MEMBERSHIP_FIELDS, SORTABLE_MEMBERSHIP_FIELD_NAMES, MEMBERSHIP_ORDER);

        //! Step 2 - one page of this school's memberships
        log.info("[listMemberships] Step 1: Reading memberships of school {}", school.getId());
        // TODO: read school memberships
        Page<SchoolMembership> page = memberships.search(school.getId(), request, pageable);

        //! Step 3 - the logins of that page only, in one read
        List<String> accountIds = page.getContent().stream().map(SchoolMembership::getUserAccountDocsId).distinct().toList();
        // TODO: read user accounts
        Map<String, UserAccount> accountsById = accountIds.isEmpty() ? Map.of()
                : accounts.findAllById(accountIds).stream().collect(Collectors.toMap(UserAccount::getId, Function.identity()));

        log.info("[listMemberships] Step 2: {} of {} memberships", page.getNumberOfElements(), page.getTotalElements());
        return PageResponse.from(page, m -> accessUtils.toMembershipRow(m, accountsById.get(m.getUserAccountDocsId())));
    }

    /**
     * Endpoint #16 — suspend, resume or end somebody's use of this school. Their other schools, and
     * their login, are not touched.
     *
     * <p>Which moves are allowed: suspend an ACTIVE one; resume a SUSPENDED one; end an ACTIVE,
     * SUSPENDED or INVITED one (ending an invite withdraws it, and its code stops working). Somebody
     * ended can be invited back with #12.
     *
     * <p>Withdrawing an invite that made the login (it is still INVITED, so no password was ever set)
     * deletes that login too, unless another school's invite is still waiting on it. Left behind, it
     * would hold the email and phone for ever: sign-up (#1) would say a school has invited them, and
     * accept (#13) would have no code. The ENDED row keeps the old login's id; #15 shows it with no
     * login, and #12 gives it the new login when they are invited back.
     *
     * <p>Never on the school's account owner, and never on yourself. That also means the last active
     * SCHOOL_ADMIN can never be taken away: the caller is one, and cannot remove themself.
     *
     * <p>Suspending or ending ends every sign-in that has this school open. An idtoken already given
     * out still works until it runs out, at most 15 minutes, but it can no longer be refreshed.
     *
     * <p>{@code @Transactional}: the membership, the sessions, the code and the login are saved
     * together.
     *
     * @param school the school open in the sign-in; the controller's gate 5 has already checked the
     *               caller is its admin
     * @param admin  the admin doing it
     * @param to     SUSPENDED, ACTIVE (resume) or ENDED; the controller picks it from the address
     */
    @Transactional
    public MembershipRowResponse changeMembershipStatus(School school, UserAccount admin, String membershipDocsId,
            MembershipStatus to, MembershipStatusRequest request) {

        //! Step 1 - the membership, in this school only
        log.info("[changeMembershipStatus] Step 1: Account {} is moving membership {} to {}", admin.getId(),
                membershipDocsId, to);
        // TODO: read school membership
        SchoolMembership membership = memberships.findById(membershipDocsId)
                .filter(m -> school.getId().equals(m.getSchoolId()))
                .orElseThrow(() -> ApiException.notFound("MEMBERSHIP_NOT_FOUND",
                        "Nobody with this membership id can use your school."));

        //! Step 2 - the version the admin read must still be the latest
        if (!request.version().equals(membership.getVersion())) {
            throw ApiException.conflict("CONCURRENT_MODIFICATION",
                    "Somebody changed this person's access since you loaded the list (version "
                            + membership.getVersion() + ", you sent " + request.version() + "). Refresh the "
                            + "list and try again.");
        }

        //! Step 3 - the move must make sense from where they are now
        MembershipStatus from = membership.getStatus();
        boolean allowed = switch (to) {
            case SUSPENDED -> from == MembershipStatus.ACTIVE;
            case ACTIVE -> from == MembershipStatus.SUSPENDED;
            case ENDED -> from == MembershipStatus.ACTIVE || from == MembershipStatus.SUSPENDED
                    || from == MembershipStatus.INVITED;
            default -> false;
        };
        if (!allowed) {
            String what = to == MembershipStatus.SUSPENDED ? "suspended" : to == MembershipStatus.ACTIVE ? "resumed" : "ended";
            throw ApiException.conflict("STATUS_CHANGE_NOT_ALLOWED",
                    "This access is " + from + ", so it cannot be " + what + ". "
                            + (to == MembershipStatus.SUSPENDED ? "Only active access can be suspended."
                                    : to == MembershipStatus.ACTIVE ? "Only suspended access can be resumed."
                                            : "It has already ended. To let them back in, invite them again."));
        }

        //! Step 4 - suspend and end need a reason
        String reason = request.reason() == null || request.reason().isBlank() ? null : request.reason().trim();
        if (to != MembershipStatus.ACTIVE && reason == null) {
            throw ApiException.badRequest("REASON_REQUIRED",
                    "Say why, in a few words. It is kept with their access and shown in the list.");
        }

        //! Step 5 - the people who can never be suspended or ended: the account owner and yourself.
        //! Together these also keep at least one active admin: the caller is one (gate 5), and the
        //! caller can never be the one taken away, so no separate "last admin" check is needed.
        if (to != MembershipStatus.ACTIVE) {
            if (Boolean.TRUE.equals(membership.getAccountOwner())) {
                throw ApiException.conflict("ACCOUNT_OWNER_PROTECTED",
                        "This is the person who set up the school. Their access can never be suspended or "
                                + "ended, or the school would have no owner.");
            }
            if (admin.getId().equals(membership.getUserAccountDocsId())) {
                throw ApiException.conflict("OWN_ACCESS",
                        "You cannot suspend or end your own access. Ask another school admin to do it.");
            }
        }

        //! Step 6 - the new status, who changed it, when and why
        membership.setStatus(to);
        membership.setStatusChangedByDocsId(admin.getId());
        membership.setStatusChangedAt(Instant.now());
        membership.setStatusReason(reason);
        // TODO: update school membership
        SchoolMembership saved = memberships.save(membership);

        //! Step 7 - suspended or ended: every sign-in with this school open ends now
        int ended = 0;
        if (to != MembershipStatus.ACTIVE) {
            // TODO: read auth sessions
            List<AuthSession> open = sessions.findBySchoolMembershipDocsIdAndActiveTrue(membership.getId());
            for (AuthSession session : open) {
                session.setActive(false);
                session.setEndedAt(saved.getStatusChangedAt());
                session.setEndReason(SessionEndReason.ACCOUNT_CLOSED);
                session.setEndedByDocsId(admin.getId());
            }
            if (!open.isEmpty()) {
                // TODO: update auth sessions
                sessions.saveAll(open);
            }
            ended = open.size();
        }

        //! Step 8 - the login, for the row in the answer
        // TODO: read user account
        UserAccount account = accounts.findById(saved.getUserAccountDocsId()).orElse(null);

        //! Step 9 - an invite that was withdrawn: its code stops working. And when the invite was what
        //! made the login (still INVITED: no password yet) and no other school's invite is waiting on
        //! it, the login goes too. Left behind, it would hold the email and phone for ever: sign-up
        //! would say a school has invited them, and accept would have no code.
        boolean loginDeleted = false;
        if (from == MembershipStatus.INVITED) {
            // TODO: read one time code
            codes.findByUserAccountDocsIdAndPurposeAndSchoolMembershipDocsId(membership.getUserAccountDocsId(),
                    OneTimeCodePurpose.INVITE, membership.getId())
                    // TODO: delete one time code
                    .ifPresent(codes::delete);
            if (account != null && account.getStatus() == UserAccountStatus.INVITED
                    && !anotherInviteWaitsOn(account, membership)) {
                // TODO: delete user account
                accounts.delete(account);
                account = null;
                loginDeleted = true;
            }
        }

        log.info("[changeMembershipStatus] Done: membership {} is {}, {} sign-in(s) ended{}", saved.getId(), to, ended,
                loginDeleted ? ", login deleted" : "");
        return accessUtils.toMembershipRow(saved, account);
    }

    /**
     * Whether a school other than the one withdrawing still has an invite waiting on this login. Only
     * asked about an INVITED login, whose memberships can only be INVITED or ENDED: accepting any one
     * of them would have made the login ACTIVE.
     */
    private boolean anotherInviteWaitsOn(UserAccount account, SchoolMembership withdrawn) {
        // TODO: read school memberships
        return memberships.findByUserAccountDocsId(account.getId()).stream()
                .anyMatch(m -> !withdrawn.getId().equals(m.getId()) && m.getStatus() == MembershipStatus.INVITED);
    }
}
