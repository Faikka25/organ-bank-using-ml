from flask import Flask, request, jsonify
from flask_cors import CORS
import random

app = Flask(__name__)
CORS(app)

class UltraSimpleOrganMatcher:
    def __init__(self):
        self.blood_compatibility = {
            'O': ['O', 'A', 'B', 'AB'],
            'A': ['A', 'AB'],
            'B': ['B', 'AB'],
            'AB': ['AB']
        }
    
    def calculate_match(self, donor, recipient):
        """Ultra-simple matching without any external dependencies"""
        score = 0
        
        # Blood group compatibility (40 points)
        if donor['bloodGroup'] in self.blood_compatibility.get(recipient['bloodGroup'], []):
            score += 40
            print(f"✅ Blood compatible: +40 points")
        else:
            print(f"❌ Blood incompatible: 0 points")
        
        # Age compatibility (20 points)
        age_diff = abs(donor['age'] - recipient['age'])
        if age_diff <= 10:
            score += 20
            print(f"✅ Excellent age match: +20 points")
        elif age_diff <= 20:
            score += 15
            print(f"⚡ Good age compatibility: +15 points")
        elif age_diff <= 30:
            score += 10
            print(f"⚠️ Moderate age difference: +10 points")
        else:
            score += 5
            print(f"❌ Significant age difference: +5 points")
        
        # Organ type match (20 points)
        if donor.get('organType') == recipient.get('requiredOrgan'):
            score += 20
            print(f"✅ Organ type match: +20 points")
        else:
            print(f"❌ Organ type mismatch: 0 points")
        
        # Random factor for simulation (20 points)
        random_bonus = random.randint(0, 20)
        score += random_bonus
        print(f"🎲 Random factor: +{random_bonus} points")
        
        final_score = min(100, score)
        print(f"🎯 Final compatibility score: {final_score}")
        
        return final_score
    
    def find_matches(self, recipient, donors):
        """Find matches with simple algorithm"""
        print(f"\n🔍 Finding matches for {recipient.get('name')}...")
        print(f"   Required organ: {recipient.get('requiredOrgan')}")
        print(f"   Blood group: {recipient.get('bloodGroup')}")
        print(f"   Urgency: {recipient.get('urgencyLevel')}")
        
        matches = []
        
        for i, donor in enumerate(donors):
            print(f"\n--- Evaluating Donor {i+1}: {donor.get('name')} ---")
            score = self.calculate_match(donor, recipient)
            
            match_info = {
                'donorId': donor.get('id'),
                'donorName': donor.get('name', 'Unknown Donor'),
                'donorAge': donor.get('age'),
                'donorBloodGroup': donor.get('bloodGroup'),
                'compatibilityScore': score,
                'successProbability': min(95, max(50, score + random.randint(-10, 20))),
                'matchLevel': self.get_match_level(score),
                'recommended': score >= 70,
                'reasons': self.get_simple_reasons(donor, recipient, score),
                'riskLevel': 'Low' if score >= 80 else 'Medium' if score >= 60 else 'High'
            }
            
            matches.append(match_info)
            print(f"💫 Match level: {match_info['matchLevel']}")
            print(f"📊 Success probability: {match_info['successProbability']}%")
        
        # Sort by score
        sorted_matches = sorted(matches, key=lambda x: x['compatibilityScore'], reverse=True)
        
        print(f"\n🎉 Found {len(sorted_matches)} potential matches")
        if sorted_matches:
            print(f"🏆 Best match: {sorted_matches[0]['donorName']} ({sorted_matches[0]['compatibilityScore']}%)")
        
        return sorted_matches
    
    def get_match_level(self, score):
        if score >= 90: return 'Excellent'
        if score >= 80: return 'Very Good' 
        if score >= 70: return 'Good'
        if score >= 60: return 'Fair'
        return 'Poor'
    
    def get_simple_reasons(self, donor, recipient, score):
        reasons = []
        
        # Blood group
        blood_ok = donor['bloodGroup'] in self.blood_compatibility.get(recipient['bloodGroup'], [])
        reasons.append('✅ Blood group compatible' if blood_ok else '❌ Blood group incompatible')
        
        # Age
        age_diff = abs(donor['age'] - recipient['age'])
        if age_diff <= 10:
            reasons.append('✅ Excellent age match')
        elif age_diff <= 20:
            reasons.append('⚡ Good age compatibility')
        else:
            reasons.append('⚠️ Age difference noted')
        
        # Organ match
        if donor.get('organType') == recipient.get('requiredOrgan'):
            reasons.append('✅ Required organ available')
        else:
            reasons.append('❌ Organ type mismatch')
        
        # Urgency
        if recipient.get('urgencyLevel') in ['High', 'Critical']:
            reasons.append('🚨 High priority case')
        
        return reasons

# Initialize the matcher
matcher = UltraSimpleOrganMatcher()

# Routes
@app.route('/health', methods=['GET'])
def health():
    return jsonify({
        'status': 'healthy',
        'service': 'Ultra Simple Organ Matcher',
        'version': '1.0.0',
        'note': 'Zero external dependencies - Pure Python only'
    })

@app.route('/predict/matches', methods=['POST'])
def predict_matches():
    try:
        data = request.json
        recipient = data.get('recipient')
        donors = data.get('donors', [])
        
        if not recipient or not donors:
            return jsonify({'error': 'Recipient and donors data required'}), 400
        
        matches = matcher.find_matches(recipient, donors)
        
        return jsonify({
            'success': True,
            'recipient': recipient.get('name', 'Unknown Recipient'),
            'matchesFound': len(matches),
            'bestMatchScore': matches[0]['compatibilityScore'] if matches else 0,
            'matches': matches
        })
        
    except Exception as e:
        return jsonify({'error': f'Prediction error: {str(e)}'}), 500

@app.route('/predict/compatibility', methods=['POST'])
def predict_compatibility():
    try:
        data = request.json
        donor = data.get('donor')
        recipient = data.get('recipient')
        
        if not donor or not recipient:
            return jsonify({'error': 'Donor and recipient data required'}), 400
        
        score = matcher.calculate_match(donor, recipient)
        
        return jsonify({
            'success': True,
            'compatibilityScore': score,
            'bloodCompatible': donor['bloodGroup'] in matcher.blood_compatibility.get(recipient['bloodGroup'], []),
            'ageDifference': abs(donor['age'] - recipient['age']),
            'organMatch': donor.get('organType') == recipient.get('requiredOrgan'),
            'matchLevel': matcher.get_match_level(score)
        })
        
    except Exception as e:
        return jsonify({'error': f'Compatibility error: {str(e)}'}), 500

@app.route('/demo/data', methods=['GET'])
def demo_data():
    """Provide demo data for testing"""
    return jsonify({
        'recipient': {
            'id': 1,
            'name': 'John Patient',
            'age': 45,
            'bloodGroup': 'O',
            'requiredOrgan': 'Kidney',
            'urgencyLevel': 'High',
            'medicalCondition': 'End-stage renal disease'
        },
        'donors': [
            {
                'id': 1,
                'name': 'Sarah Johnson',
                'age': 35,
                'bloodGroup': 'O',
                'organType': 'Kidney',
                'status': 'Available'
            },
            {
                'id': 2, 
                'name': 'Mike Chen',
                'age': 42,
                'bloodGroup': 'A',
                'organType': 'Kidney',
                'status': 'Available'
            },
            {
                'id': 3,
                'name': 'Emma Davis',
                'age': 28,
                'bloodGroup': 'O',
                'organType': 'Kidney', 
                'status': 'Available'
            }
        ]
    })
@app.route('/predict', methods=['POST'])
def predict():
    """Compatibility endpoint that Node.js expects"""
    try:
        data = request.json
        patient_data = data.get('patient_data', {})
        donor_data = data.get('donor_data', {})
        
        print("🎯 Received prediction request from Node.js")
        print(f"Patient: {patient_data}")
        print(f"Donor: {donor_data}")
        
        # Convert from Node.js format to our format
        recipient = {
            'name': 'Patient',
            'age': patient_data.get('age', 0),
            'bloodGroup': patient_data.get('blood_type', 'O').replace('+', '').replace('-', ''),
            'requiredOrgan': donor_data.get('organ_type', 'Kidney'),
            'urgencyLevel': patient_data.get('medical_urgency', 'Medium')
        }
        
        donor = {
            'name': 'Donor',
            'age': donor_data.get('age', 0),
            'bloodGroup': donor_data.get('blood_type', 'O').replace('+', '').replace('-', ''),
            'organType': donor_data.get('organ_type', 'Kidney')
        }
        
        # Calculate compatibility
        score = matcher.calculate_match(donor, recipient)
        
        return jsonify({
            "match_probability": score / 100,
            "compatibility_score": score,
            "recommendation": "High compatibility match" if score >= 70 else "Medium match",
            "details": {
                "blood_type_match": donor['bloodGroup'] in matcher.blood_compatibility.get(recipient['bloodGroup'], []),
                "age_compatibility": abs(donor['age'] - recipient['age']) <= 20,
                "organ_type": donor_data.get('organ_type', 'unknown'),
                "urgency_level": patient_data.get('medical_urgency', 'medium')
            }
        })
        
    except Exception as e:
        print(f"❌ Prediction error: {e}")
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    print("🚀 ULTRA SIMPLE ORGAN MATCHING SERVICE")
    print("=" * 60)
    print("✅ ZERO external dependencies required!")
    print("✅ Pure Python implementation!")
    print("✅ Ready to use immediately!")
    print("✅ No ML libraries needed!")
    print("=" * 60)
    print("📍 Endpoints:")
    print("   GET  /health")
    print("   POST /predict/matches")
    print("   POST /predict/compatibility") 
    print("   GET  /demo/data")
    print("=" * 60)
    print("Starting server on http://localhost:5001...")
    print("Press Ctrl+C to stop the server")
    print("=" * 60)
    
    app.run(host='0.0.0.0', port=5001, debug=True)