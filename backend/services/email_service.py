import yaml
import os

def verify_employee_email(email: str, yaml_path: str = "../../config/employees.yaml") -> bool:
    """
    Verifies if the given email exists in the employees YAML file.
    """
    try:
        # Resolve path relative to this script's directory if it's a relative path
        if not os.path.isabs(yaml_path):
            script_dir = os.path.dirname(os.path.abspath(__file__))
            yaml_path = os.path.join(script_dir, yaml_path)
        
        if not os.path.exists(yaml_path):
            print(f"[DEBUG] YAML file not found at: {yaml_path}")
            return False

        with open(yaml_path, 'r') as file:
            content = file.read()
            data = yaml.safe_load(content)
            
        allowed_emails = set()
        
        # Method 1: Standard YAML parsing
        if data and 'employees' in data:
            for emp in data['employees']:
                email_val = emp.get('email')
                if email_val:
                    allowed_emails.add(str(email_val).strip().lower())
        
        # Method 2: Regex fallback (captures 'email: ...' lines directly)
        import re
        email_matches = re.findall(r'email:\s*([\w\.-]+@[\w\.-]+\.\w+)', content)
        for m in email_matches:
            allowed_emails.add(m.strip().lower())
            
        target_email = email.strip().lower()
        is_match = target_email in allowed_emails
        print(f"[DEBUG] Checking email: '{target_email}' against {len(allowed_emails)} unique records. Match: {is_match}")
        
        return is_match
    except Exception as e:
        print(f"[DEBUG] Error verifying email: {e}")
        return False

if __name__ == "__main__":
    # Quick test
    test_email = "kbhandakkar@microproindia.com"
    print(f"Verifying {test_email}: {verify_employee_email(test_email)}")
    
    test_email_fail = "invalid@example.com"
    print(f"Verifying {test_email_fail}: {verify_employee_email(test_email_fail)}")
