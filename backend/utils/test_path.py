import os
import yaml

def test_verify():
    yaml_path = "../employees.yaml"
    script_dir = os.path.dirname(os.path.abspath(__file__))
    abs_yaml_path = os.path.join(script_dir, yaml_path)
    
    print(f"Script Dir: {script_dir}")
    print(f"Resolved Path: {abs_yaml_path}")
    print(f"Path exists: {os.path.exists(abs_yaml_path)}")
    
    if os.path.exists(abs_yaml_path):
        with open(abs_yaml_path, 'r') as f:
            data = yaml.safe_load(f)
            emails = [e.get('email', '').strip().lower() for e in data.get('employees', [])]
            print(f"First 5 emails: {emails[:5]}")
            print(f"Total emails: {len(emails)}")
            check = 'snakhate@microproindia.com'
            print(f"Checking '{check}': {check in emails}")

if __name__ == '__main__':
    test_verify()
