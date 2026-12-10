"""Validate source-specific completion controls without changing field geometry.

Inputs are trusted renderer outputs, never browser-supplied signing instructions.
Controls may only reference fields and signers in their own source document.
"""
from copy import deepcopy
import re


def namespace_completion_controls(fields_by_file, checkbox_groups, conditional_rules,
                                  recipient_map, recipients, *, prefix=""):
    """Namespace controls with their fields; never leave dangling references."""
    fields={f['api_id']:f for group in fields_by_file for f in group}
    groups=[];names=set()
    if not isinstance(checkbox_groups,list) or not isinstance(conditional_rules,list):
        raise ValueError('Review the document completion controls.')
    for original in checkbox_groups:
        group=deepcopy(original)
        if not isinstance(group,dict) or set(group)-{'group_name','recipient_id','checkbox_ids','validation','required','min_value','max_value','exact_value'}:
            raise ValueError('Review the checkbox selection requirements.')
        name=group.get('group_name');ids=group.get('checkbox_ids');recipient=group.get('recipient_id')
        if (not isinstance(name,str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,100}',name) or name in names
                or not isinstance(ids,list) or len(ids)<2 or any(not isinstance(v,str) for v in ids)
                or len(set(ids))!=len(ids) or recipient not in recipient_map
                or recipient_map[recipient] not in recipients
                or any(key not in fields or fields[key].get('type')!='checkbox' or fields[key].get('recipient_id')!=recipient for key in ids)):
            raise ValueError('Review the checkbox field and signer assignments.')
        names.add(name)
        if group.get('validation')!='exact' or type(group.get('exact_value')) is not int or not 1<=group['exact_value']<=len(ids) or type(group.get('required')) is not bool:
            raise ValueError('Use an explicit exact-selection checkbox requirement.')
        group.update(group_name=prefix+name,checkbox_ids=[prefix+v for v in ids],recipient_id=recipient_map[recipient])
        groups.append(group)
    rules=[]
    for original in conditional_rules:
        rule=deepcopy(original)
        if not isinstance(rule,dict) or set(rule)-{'target_id','action_type','action_field_ids','conditions'}:
            raise ValueError('Review the conditional completion requirements.')
        target=rule.get('target_id');actions=rule.get('action_field_ids');conditions=rule.get('conditions')
        if (not isinstance(target,str) or target not in fields or rule.get('action_type') not in {'show','hide','require'}
                or not isinstance(actions,list) or not actions or any(not isinstance(v,str) or v not in fields or v==target for v in actions)
                or len(set(actions))!=len(actions) or not isinstance(conditions,list) or not 1<=len(conditions)<=5):
            raise ValueError('A conditional rule references an unavailable field.')
        owner=fields[target]['recipient_id']
        for index,condition in enumerate(conditions,start=1):
            if (not isinstance(condition,dict) or set(condition)-{'condition_type','status','field_api_ids','position','join_operator'}
                    or condition.get('condition_type') not in {'any_of','all_of','none_of','not_all_of'}
                    or condition.get('status') not in {'completed','not_completed'}
                    or condition.get('join_operator','and_operator') not in {'and_operator','or_operator'}
                    or not isinstance(condition.get('field_api_ids'),list) or not condition['field_api_ids']
                    or any(not isinstance(v,str) or v not in fields for v in condition['field_api_ids'])):
                raise ValueError('Review the conditional field trigger.')
            if any(fields[v]['recipient_id']!=owner for v in actions+condition['field_api_ids']):
                raise ValueError('A completion rule cannot change another signer’s fields.')
            condition.update(field_api_ids=[prefix+v for v in condition['field_api_ids']],position=index)
        rule.update(target_id=prefix+target,action_field_ids=[prefix+v for v in actions])
        rules.append(rule)
    return groups,rules
