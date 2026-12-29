package com.orbitastra.backend.services.identity.utils;

import java.util.List;

import org.springframework.stereotype.Component;

/**
 * The small jobs {@link com.orbitastra.backend.services.identity.SchoolAccessService} needs.
 *
 * <p>Nothing here reads or writes the database, or sends anything. A method here never calls another
 * method here.
 */
@Component
public class SchoolAccessServiceUtils {

    /**
     * The invite email: who invited them, to which school, as what, and the 6-digit code.
     * {@code hadLoginAlready} changes the last step: somebody with a login uses their own password,
     * somebody new chooses one. {@code again} adds that the old code no longer works.
     *
     * Used by:
     * - inviteStaff()
     */
    public String inviteEmailText(String fullName, String invitedByName, String schoolName, List<String> roleKeys,
            String login, String code, String worksUntil, boolean hadLoginAlready, boolean again) {
        String lastStep = hadLoginAlready
                ? "You already have an Orbit Sphere login, so use your own password. The school does not "
                        + "see it and cannot change it."
                : "Choose a password for your new login. Nobody at the school will see it.";
        return "Hello " + fullName + ",\n\n"
                + invitedByName + " has invited you to " + schoolName + " on Orbit Sphere, as "
                + String.join(", ", roleKeys) + ".\n\n"
                + "Your code is " + code + "\n"
                + "It works until " + worksUntil + ".\n\n"
                + "Open 'Accept invite' and enter " + login + ", this code and a password. " + lastStep + "\n\n"
                + (again ? "Any invite code we sent you before for this school no longer works.\n\n" : "")
                + "If you did not expect this, you can ignore this email.";
    }

    /**
     * What happens next, in words, for the admin: where the code went, or that they must hand it over.
     *
     * Used by:
     * - inviteStaff()
     */
    public String inviteNextStep(String sentTo, boolean emailed, boolean emailOn, boolean codeShown,
            String worksUntil) {
        if (codeShown) {
            return "This person has no email, so nothing was sent. Give them the code shown here, yourself. "
                    + "It is shown only this once and works until " + worksUntil + ". They accept with "
                    + "their phone number, the code and a password they choose.";
        }
        if (emailed) {
            return "We emailed " + sentTo + " a 6-digit code. It works until " + worksUntil
                    + ". They accept the invite with it.";
        }
        if (emailOn) {
            return "The invite is saved, but we could not send the email to " + sentTo + ". Try sending "
                    + "it again in a minute.";
        }
        return "Email is switched off on this server, so nothing was sent to " + sentTo
                + ". The 6-digit code is in the server log.";
    }
}
