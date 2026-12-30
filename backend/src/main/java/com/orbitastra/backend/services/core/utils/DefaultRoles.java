package com.orbitastra.backend.services.core.utils;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

import com.orbitastra.backend.models.identity.embedded.RoleDefinition;
import com.orbitastra.backend.models.identity.embedded.RolePermission;
import com.orbitastra.backend.models.identity.enums.AppModule;
import com.orbitastra.backend.models.identity.enums.DataScope;
import com.orbitastra.backend.models.identity.enums.PermissionAction;

/**
 * The six roles every school starts with.
 *
 * <p><b>This file and {@code memory/product/roles-and-permissions.md} must always say the same
 * thing.</b> That page explains each role in plain words; this file is what is saved. Change both
 * together.
 *
 * <p>It only builds the roles and saves nothing. Provisioning ({@code completeProvisioning}) adds
 * the ones a school does not have yet, and never touches a role the school already has, so a
 * school's own changes are never overwritten. Running provisioning again on an older school is how
 * it gets roles that were added here later.
 *
 * <p>All six are {@code systemManaged}: a school can never delete them or change their key, because
 * memberships store the key. A school adds its own roles (Librarian, Warden, HR) on top.
 *
 * <p>SCHOOL_ADMIN gets every part of the app, every action, the whole school. It is the only way the
 * first person can set anything up, so it is never narrowed.
 */
public final class DefaultRoles {

    private DefaultRoles() {
    }

    /**
     * The six starting roles, in the order they are shown.
     *
     * Used by:
     * - completeProvisioning()
     */
    public static List<RoleDefinition> forSchool() {
        List<RoleDefinition> roles = new ArrayList<>();

        //! 1. SCHOOL_ADMIN - everything, everywhere
        roles.add(role("SCHOOL_ADMIN", "School Administrator",
                "Everything, for the whole school. The only role that can invite people, change "
                        + "roles, change school settings and see the subscription.",
                everyModule(DataScope.SCHOOL, AppModule.values(),
                        PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT,
                        PermissionAction.DELETE, PermissionAction.APPROVE, PermissionAction.EXPORT)));

        //! 2. PRINCIPAL - sees everything, runs the academic side, allows what others raise
        Map<AppModule, RolePermission> principal = new LinkedHashMap<>();
        for (AppModule module : AppModule.values()) {
            if (module == AppModule.SUBSCRIPTION || module == AppModule.USER_ACCESS) {
                continue;
            }
            add(principal, module, DataScope.SCHOOL, PermissionAction.VIEW, PermissionAction.EXPORT);
        }
        add(principal, AppModule.USER_ACCESS, DataScope.SCHOOL, PermissionAction.VIEW);
        for (AppModule module : List.of(AppModule.ACADEMICS, AppModule.TIMETABLE, AppModule.EXAMINATIONS,
                AppModule.CONDUCT)) {
            add(principal, module, DataScope.SCHOOL,
                    PermissionAction.CREATE, PermissionAction.EDIT, PermissionAction.APPROVE);
        }
        for (AppModule module : List.of(AppModule.ADMISSIONS, AppModule.STAFF, AppModule.FEES_CONCESSIONS,
                AppModule.FEES_AID, AppModule.PAYROLL, AppModule.PROCUREMENT_PAYMENTS, AppModule.GALLERY)) {
            add(principal, module, DataScope.SCHOOL, PermissionAction.APPROVE);
        }
        add(principal, AppModule.NOTIFICATIONS, DataScope.SCHOOL, PermissionAction.CREATE);
        roles.add(role("PRINCIPAL", "Principal",
                "Sees everything, runs the academic side, and approves what others raise. Does not "
                        + "manage the school's account.",
                new ArrayList<>(principal.values())));

        //! 3. TEACHER - their own classes only
        Map<AppModule, RolePermission> teacher = new LinkedHashMap<>();
        for (AppModule module : List.of(AppModule.ATTENDANCE, AppModule.HOMEWORK, AppModule.EXAMINATIONS)) {
            add(teacher, module, DataScope.ASSIGNED,
                    PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT);
        }
        for (AppModule module : List.of(AppModule.CONDUCT, AppModule.NOTIFICATIONS, AppModule.GALLERY)) {
            add(teacher, module, DataScope.ASSIGNED, PermissionAction.VIEW, PermissionAction.CREATE);
        }
        add(teacher, AppModule.TIMETABLE, DataScope.ASSIGNED, PermissionAction.VIEW);
        add(teacher, AppModule.STUDENTS, DataScope.ASSIGNED, PermissionAction.VIEW);
        roles.add(role("TEACHER", "Teacher",
                "Their own classes: attendance, homework and marks. No fees, no staff records, no pay, "
                        + "no health notes.",
                new ArrayList<>(teacher.values())));

        //! 4. ACCOUNTANT - raises and records money, never allows a discount or a payment alone
        Map<AppModule, RolePermission> accountant = new LinkedHashMap<>();
        for (AppModule module : List.of(AppModule.FEES_BILLING, AppModule.FEES_PAYMENTS, AppModule.PAYROLL,
                AppModule.PROCUREMENT_PAYMENTS)) {
            add(accountant, module, DataScope.SCHOOL, PermissionAction.VIEW, PermissionAction.CREATE,
                    PermissionAction.EDIT, PermissionAction.EXPORT);
        }
        for (AppModule module : List.of(AppModule.FEES_CONCESSIONS, AppModule.FEES_AID)) {
            add(accountant, module, DataScope.SCHOOL, PermissionAction.VIEW, PermissionAction.CREATE);
        }
        add(accountant, AppModule.FEES_SETUP, DataScope.SCHOOL, PermissionAction.VIEW);
        add(accountant, AppModule.STUDENTS, DataScope.SCHOOL, PermissionAction.VIEW);
        add(accountant, AppModule.REPORTS, DataScope.SCHOOL, PermissionAction.VIEW, PermissionAction.EXPORT);
        roles.add(role("ACCOUNTANT", "Accountant",
                "Fees, payroll and vendor bills: raises and records them. Cannot approve a discount or "
                        + "release a payment alone.",
                new ArrayList<>(accountant.values())));

        //! 5. FRONT_OFFICE - admissions, the gate, and first contact with parents
        Map<AppModule, RolePermission> frontOffice = new LinkedHashMap<>();
        for (AppModule module : List.of(AppModule.ADMISSIONS, AppModule.STUDENTS, AppModule.GATE)) {
            add(frontOffice, module, DataScope.SCHOOL,
                    PermissionAction.VIEW, PermissionAction.CREATE, PermissionAction.EDIT);
        }
        for (AppModule module : List.of(AppModule.DOCUMENTS, AppModule.NOTIFICATIONS)) {
            add(frontOffice, module, DataScope.SCHOOL, PermissionAction.VIEW, PermissionAction.CREATE);
        }
        for (AppModule module : List.of(AppModule.ATTENDANCE, AppModule.TIMETABLE, AppModule.TRANSPORT)) {
            add(frontOffice, module, DataScope.SCHOOL, PermissionAction.VIEW);
        }
        roles.add(role("FRONT_OFFICE", "Front Office",
                "Reception: inquiries and admissions, registering students, visitors and gate passes, "
                        + "certificates.",
                new ArrayList<>(frontOffice.values())));

        //! 6. GUARDIAN - their own child only, read-mostly
        Map<AppModule, RolePermission> guardian = new LinkedHashMap<>();
        for (AppModule module : List.of(AppModule.STUDENTS, AppModule.ATTENDANCE, AppModule.HOMEWORK,
                AppModule.EXAMINATIONS, AppModule.FEES_BILLING)) {
            add(guardian, module, DataScope.OWN, PermissionAction.VIEW);
        }
        //! CREATE so a parent can start a payment, never EDIT a bill.
        add(guardian, AppModule.FEES_PAYMENTS, DataScope.OWN, PermissionAction.VIEW, PermissionAction.CREATE);
        roles.add(role("GUARDIAN", "Parent or Guardian",
                "Their own child only: records, attendance, homework, marks and fees. Can pay fees.",
                new ArrayList<>(guardian.values())));

        return roles;
    }

    /** One system role, switched on. Used only inside this file. */
    private static RoleDefinition role(String roleKey, String name, String description,
            List<RolePermission> permissions) {
        return RoleDefinition.builder()
                .roleKey(roleKey)
                .name(name)
                .description(description)
                .permissions(permissions)
                .systemManaged(true)
                .active(true)
                .build();
    }

    /** The same actions on each of these modules, at one scope. Used only inside this file. */
    private static List<RolePermission> everyModule(DataScope scope, AppModule[] modules,
            PermissionAction... actions) {
        List<RolePermission> permissions = new ArrayList<>();
        for (AppModule module : modules) {
            permissions.add(RolePermission.builder()
                    .module(module)
                    .actions(new LinkedHashSet<>(List.of(actions)))
                    .scope(scope)
                    .build());
        }
        return permissions;
    }

    /**
     * Adds actions to one module of a role being built. If the module is already there, the actions
     * join the ones it has, so a role is written as "VIEW on everything, then APPROVE on these"
     * without two lines for one module. Used only inside this file.
     */
    private static void add(Map<AppModule, RolePermission> permissions, AppModule module, DataScope scope,
            PermissionAction... actions) {
        RolePermission line = permissions.computeIfAbsent(module, key -> RolePermission.builder()
                .module(key)
                .actions(new LinkedHashSet<>())
                .scope(scope)
                .build());
        line.getActions().addAll(List.of(actions));
    }
}
