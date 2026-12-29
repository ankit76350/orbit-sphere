package com.orbitastra.backend.repositories.identity.schoolmembership;

import java.util.ArrayList;
import java.util.List;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;

import com.orbitastra.backend.dto.identity.staffaccess.request.MembershipSearchRequest;
import com.orbitastra.backend.models.identity.SchoolMembership;

import lombok.RequiredArgsConstructor;

/**
 * The custom part of {@link SchoolMembershipRepository}. Spring finds it by its name: the
 * repository's name plus "Impl", in the same folder. Rename or move it and the app still starts,
 * but fails the first time somebody calls it.
 */
@RequiredArgsConstructor
public class SchoolMembershipRepositoryImpl implements SchoolMembershipRepositoryCustom {

    private final MongoTemplate mongo;

    @Override
    public Page<SchoolMembership> search(String schoolId, MembershipSearchRequest request, Pageable pageable) {

        //! step 1 - the school, always, and never from the caller; then whichever filters were sent
        List<Criteria> filters = new ArrayList<>();
        filters.add(Criteria.where("schoolId").is(schoolId));
        if (request.status() != null) {
            filters.add(Criteria.where("status").is(request.status()));
        }
        if (request.roleKey() != null && !request.roleKey().isBlank()) {
            // roleKeys is a list: this matches anybody whose list holds the key
            filters.add(Criteria.where("roleKeys").is(request.roleKey().trim()));
        }
        if (request.personType() != null) {
            filters.add(Criteria.where("personType").is(request.personType()));
        }
        Criteria criteria = new Criteria().andOperator(filters.toArray(new Criteria[0]));

        //! step 2 - how many match
        // TODO: read school memberships (how many match)
        long total = mongo.count(new Query(criteria), SchoolMembership.class);

        //! step 3 - one page of them
        // TODO: read school memberships (one page of them)
        List<SchoolMembership> rows = mongo.find(new Query(criteria).with(pageable), SchoolMembership.class);

        return new PageImpl<>(rows, pageable, total);
    }
}
