package com.orbitastra.backend.models.identity;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.mapping.Document;

import com.orbitastra.backend.models.base.SchoolBase;
import com.orbitastra.backend.models.identity.enums.MembershipStatus;
import com.orbitastra.backend.models.identity.enums.PersonType;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.experimental.SuperBuilder;

/**
 * Who one login is inside one school, and what they may do there.
 *
 * <p>UserAccount answers "who is signing in". This answers "who are they here". They are separate
 * because one person can have more than one answer:
 *
 * <ul>
 *   <li>a teacher whose own child studies at the school — one STAFF row and one GUARDIAN row</li>
 *   <li>a parent with children at two schools — one GUARDIAN row in each school</li>
 *   <li>an owner with two schools — one STAFF row in each school</li>
 * </ul>
 *
 * <p>In all three the person still has one email and one password.
 *
 * <p><b>An account with no row here has no school.</b> That is how every school owner starts, right
 * after sign-up. Setting up the school adds their first row.
 *
 * <p><b>The roles are only for this school.</b> They sit here and not on the account, so being an
 * administrator in one school gives nothing in another. A teacher who is also a parent uses one row
 * at a time, so their parent view never gets their teacher permissions.
 *
 * <p>Stopping somebody here stops them in this school only. A school must never be able to close a
 * login that another school also uses.
 *
 * <p>The roles are a plain list, not one record per role given. A permission check then needs only
 * this row and the school's roles document. The cost is that we do not keep who gave one particular
 * role, or when, and a role cannot end on a date by itself.
 *
 * <p>The service checks that the person named exists in this school, that every key in
 * {@code roleKeys} is an active role of this school, that nobody adds a role to themself, and that
 * the last person able to manage user access in the school is never suspended or loses that role.
 */
@Document(collection = "school_memberships")
@CompoundIndexes({
        // One login is at most one staff member, one guardian and one student in a school. Also
        // answers "which schools does this person have", which every sign-in asks.
        @CompoundIndex(
                name = "account_school_person_type_uniq",
                def = "{'userAccountDocsId': 1, 'schoolId': 1, 'personType': 1}",
                unique = true),
        // One staff member, guardian or student has at most one login.
        @CompoundIndex(
                name = "school_membership_person_uniq",
                def = "{'schoolId': 1, 'personType': 1, 'personDocsId': 1}",
                unique = true),
        @CompoundIndex(
                name = "school_membership_status_idx",
                def = "{'schoolId': 1, 'status': 1, 'personType': 1}"),
        @CompoundIndex(
                name = "school_membership_role_idx",
                def = "{'schoolId': 1, 'roleKeys': 1, 'status': 1}")
})
@Data
@EqualsAndHashCode(callSuper = true)
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
public class SchoolMembership extends SchoolBase {

    // Links to UserAccount.id. Example: "67b11223dc3f7d0011223344"
    @NotBlank
    private String userAccountDocsId;

    // What kind of person they are in this school. Example: PersonType.STAFF
    @NotNull
    private PersonType personType;

    // Links to Staff.id, Guardian.id or Student.id, depending on personType.
    // Example: "67aa15d9dc3f7d0044444444"
    @NotBlank
    private String personDocsId;

    // The roleKey of each role they hold in this school. What they may do is everything these
    // roles allow added together. Empty means they can open the school and do nothing.
    // Keys, not ids: a role is an entry inside the school's Role document and has no id.
    // Example: ["SCHOOL_ADMIN", "TEACHER"]
    @Builder.Default
    private List<String> roleKeys = new ArrayList<>();

    // Example: MembershipStatus.ACTIVE
    @NotNull
    @Builder.Default
    private MembershipStatus status = MembershipStatus.INVITED;

    // True only for the person who set up the school (identity #8), its account holder. Their
    // membership can never be suspended or ended, nor lose SCHOOL_ADMIN, and their Staff record
    // can never be deleted: the school would be left with nobody who owns it.
    // personType stays STAFF: it says which collection personDocsId is in, not who they are.
    // Example: true
    @NotNull
    @Builder.Default
    private Boolean accountOwner = false;

    // When they accepted the invite, or finished setting up the school.
    // Example: 2026-12-17T06:20:00Z
    private Instant joinedAt;

    // When they last opened this school. Sign-in opens the one used most recently.
    // Example: 2026-12-17T08:12:00Z
    private Instant lastUsedAt;

    // Links to the UserAccount.id that last changed the status.
    // Example: "67b11223dc3f7d0011223355"
    private String statusChangedByDocsId;

    // Example: 2026-12-17T09:15:00Z
    private Instant statusChangedAt;

    // Needed whenever the status becomes SUSPENDED or ENDED.
    // Example: "Left the school at the end of the 2026-2027 session."
    private String statusReason;
}
