// server.js
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import supabase from './db.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// ----------------------------------------
// LOG BÁSICO DAS REQUISIÇÕES
// ----------------------------------------
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

// ----------------------------------------
// ROTA RAIZ
// ----------------------------------------
app.get('/', (req, res) => {
  res.send('API BarberPrime OK (Supabase Client)');
});

// ========================================
// USUÁRIOS
// ========================================

// CADASTRAR
app.post('/usuarios', async (req, res) => {
  const { nome, email, senha } = req.body;

  if (!nome || !email || !senha) {
    return res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios.' });
  }

  try {
    // Verifica email duplicado
    const { data: existentes, error: erroBusca } = await supabase
      .from('usuarios')
      .select('id')
      .eq('email', email);

    if (erroBusca) {
      console.error('Erro ao verificar e-mail:', erroBusca);
      return res.status(500).json({ erro: 'Erro interno ao verificar usuário.' });
    }

    if (existentes && existentes.length > 0) {
      return res.status(400).json({ erro: 'E-mail já cadastrado.' });
    }

    const senhaHash = await bcrypt.hash(senha, 10);

    const { data, error } = await supabase
      .from('usuarios')
      .insert({
        nome,
        email,
        senha_hash: senhaHash
      })
      .select('id, nome, email')
      .single();

    if (error) {
      console.error('Erro ao inserir usuário:', error);
      return res.status(500).json({ erro: 'Erro ao cadastrar usuário.' });
    }

    return res.status(201).json({
      mensagem: 'Usuário cadastrado com sucesso.',
      usuario: data
    });

  } catch (err) {
    console.error('Erro inesperado:', err);
    return res.status(500).json({ erro: 'Erro inesperado ao cadastrar usuário.' });
  }
});

// LOGIN
app.post('/login', async (req, res) => {
  const { email, senha } = req.body;

  if (!email || !senha) {
    return res.status(400).json({ erro: 'E-mail e senha são obrigatórios.' });
  }

  try {
    const { data: usuarios, error } = await supabase
      .from('usuarios')
      .select('*')
      .eq('email', email)
      .limit(1);

    if (error) {
      console.error('Erro ao buscar usuário:', error);
      return res.status(500).json({ erro: 'Erro interno ao buscar usuário.' });
    }

    if (!usuarios || usuarios.length === 0) {
      return res.status(401).json({ erro: 'Usuário ou senha inválidos.' });
    }

    const usuario = usuarios[0];

    const senhaConfere = await bcrypt.compare(senha, usuario.senha_hash);

    if (!senhaConfere) {
      return res.status(401).json({ erro: 'Usuário ou senha inválidos.' });
    }

    return res.json({
      mensagem: 'Login realizado com sucesso.',
      usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email }
    });

  } catch (err) {
    console.error('Erro inesperado no login:', err);
    return res.status(500).json({ erro: 'Erro interno ao realizar login.' });
  }
});

// ========================================
// AGENDAMENTOS
// ========================================

// CRIAR AGENDAMENTO
app.post('/agendamentos', async (req, res) => {
  const { nome_cliente, email, telefone, servico, data, hora, observacoes } = req.body;

  try {
    const { data: inserido, error } = await supabase
      .from('agendamentos')
      .insert({
        nome_cliente,
        email,
        telefone,
        servico,
        data,
        hora,
        observacoes
      })
      .select('*')
      .single();

    if (error) {
      console.error('Erro ao criar agendamento:', error);
      return res.status(500).json({ erro: 'Erro ao criar agendamento.' });
    }

    return res.status(201).json(inserido);

  } catch (err) {
    console.error('Erro inesperado ao criar agendamento:', err);
    return res.status(500).json({ erro: 'Erro inesperado ao criar agendamento.' });
  }
});

// LISTAR AGENDAMENTOS
app.get('/agendamentos', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('agendamentos')
      .select('*')
      .order('data', { ascending: true })
      .order('hora', { ascending: true });

    if (error) {
      console.error('Erro ao listar agendamentos:', error);
      return res.status(500).json({ erro: 'Erro ao listar agendamentos.' });
    }

    return res.json(data || []);

  } catch (err) {
    console.error('Erro inesperado ao listar agendamentos:', err);
    return res.status(500).json({ erro: 'Erro inesperado ao listar agendamentos.' });
  }
});

// DELETAR AGENDAMENTO
app.delete('/agendamentos/:id', async (req, res) => {
  const id = req.params.id;

  try {
    const { error } = await supabase
      .from('agendamentos')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Erro ao deletar agendamento:', error);
      return res.status(500).json({
        erro: 'Erro ao deletar agendamento.',
        detalhe: error.message
      });
    }

    return res.json({ mensagem: 'Agendamento removido (se existia).' });

  } catch (err) {
    console.error('Erro inesperado ao deletar:', err);
    return res.status(500).json({ erro: 'Erro inesperado ao deletar agendamento.' });
  }
});

// ========================================
// RELATÓRIO — AGRUPAMENTO EM JAVASCRIPT
// ========================================

app.get('/relatorio', async (req, res) => {
  try {
    const { data: filtroData } = req.query; // ?data=YYYY-MM-DD ou vazio

    // pega todos os agendamentos
    const { data, error } = await supabase
      .from('agendamentos')
      .select('*');

    if (error) {
      console.error('Erro ao buscar agendamentos para relatório:', error);
      return res.status(500).json({ erro: 'Erro ao gerar relatório.' });
    }

    if (!data || data.length === 0) {
      return res.json([]);
    }

    // filtrar opcionalmente pela data
    const filtrados = filtroData
      ? data.filter(a => a.data === filtroData)
      : data;

    // agrupar manualmente
    const mapa = {};

    for (const item of filtrados) {
      const chave = `${item.data}||${item.servico}`;

      if (!mapa[chave]) {
        mapa[chave] = { data: item.data, servico: item.servico, count: 0 };
      }

      mapa[chave].count += 1;
    }

    return res.json(Object.values(mapa));

  } catch (err) {
    console.error('Erro inesperado no relatório:', err);
    return res.status(500).json({ erro: 'Erro inesperado ao gerar relatório.' });
  }
});

// ----------------------------------------
// INICIAR SERVIDOR
// ----------------------------------------
const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`Backend rodando na porta ${PORT}`);
});
