package com.orbitastra.backend.services.identity.utils;

import org.springframework.stereotype.Component;

/**
 * The small jobs {@link com.orbitastra.backend.services.identity.PlatformAuthService} needs.
 *
 * <p>Nothing here reads or writes the database, or sends anything. A method here never calls another
 * method here.
 */
@Component
public class PlatformAuthServiceUtils {

    /**
     * The invite email: the admin's password and the 6-digit code. With email switched off the email
     * is written to the server log, so the password is left out of it. {@code again} is true when it
     * is sent again (#22), so it says the old password and code stop working.
     *
     * Used by:
     * - addPlatformUser()
     * - reinvitePlatformUser()
     */
    public String inviteEmailText(String fullName, String email, String password, String code, long minutes,
            boolean emailOn, boolean again) {
        String passwordLine = emailOn ? password : "(not written to the log: the admin gives it to you)";
        return "Hello " + fullName + ",\n\n"
                + "You have been added as an Orbit Sphere platform user.\n\n"
                + "Your email: " + email + "\n"
                + "Your password: " + passwordLine + "\n"
                + "Your code is " + code + "\n\n"
                + "Enter your email, this code and this password to verify your email. The code works for "
                + minutes + " minutes; if it runs out, ask for a new one with 'Send a new code'. Then "
                + "choose a new password of your own.\n\n"
                + (again ? "Any password or code we sent you before no longer works.\n\n" : "")
                + "If you did not expect this, contact support.";
    }

    /**
     * What happens next, in words, for the admin: whether the invite email really went out.
     *
     * Used by:
     * - addPlatformUser()
     * - reinvitePlatformUser()
     */
    public String inviteNextStep(boolean sent, boolean emailOn, String email, long minutes) {
        if (sent) {
            return "We emailed " + email + " their password and a 6-digit code. The code works for "
                    + minutes + " minutes. After they verify their email, they must choose a new password.";
        }
        if (emailOn) {
            return "The platform user is saved, but we could not send the email. Give them the password "
                    + "yourself; they can ask for a new code with 'Send a new code'.";
        }
        return "Email is switched off on this server, so nothing was sent. The 6-digit code is in the "
                + "server log; the password is not. Give them the password yourself.";
    }
}
